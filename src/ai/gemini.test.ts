import { describe, expect, test, vi } from 'vitest';
import { createGeminiClassifier, generateWithFallback, MAX_CHARS, MAX_PARAGRAPHS } from './gemini';
import { AiUnavailable, type AiLabel } from './classify';
import { fixtureLabels, fixtureParagraphs } from './fixtures';

const paragraphs = fixtureParagraphs();
const ok = (labels: AiLabel[] = fixtureLabels()) => vi.fn().mockResolvedValue(JSON.stringify(labels));
const reason = async (p: Promise<unknown>) => (await p.then(() => null, (e) => e)) as AiUnavailable | null;

describe('createGeminiClassifier', () => {
  test('valid JSON becomes labels, and the prompt carries the paragraphs', async () => {
    const generate = ok();
    const labels = await createGeminiClassifier(generate)(paragraphs);
    expect(labels).toHaveLength(paragraphs.length);
    expect(labels[0]).toEqual({ i: 0, label: 'group' });
    expect(generate).toHaveBeenCalledTimes(1);
    expect(String(generate.mock.calls[0][0])).toContain('Example Print');
  });

  test('JSON wrapped in a markdown fence is still accepted', async () => {
    const generate = vi.fn().mockResolvedValue('```json\n' + JSON.stringify(fixtureLabels()) + '\n```');
    expect(await createGeminiClassifier(generate)(paragraphs)).toHaveLength(paragraphs.length);
  });

  test('malformed JSON or an unusable answer is reported as invalid', async () => {
    const e1 = await reason(createGeminiClassifier(vi.fn().mockResolvedValue('not json'))(paragraphs));
    expect(e1).toBeInstanceOf(AiUnavailable);
    expect(e1!.reason).toBe('invalid');
    const e2 = await reason(createGeminiClassifier(vi.fn().mockResolvedValue('{"a":1}'))(paragraphs));
    expect(e2!.reason).toBe('invalid');
  });

  test.each([
    [{ status: 429 }],
    [{ customData: { status: 429 } }],
    [{ customErrorData: { status: 429 } }],
    [new Error('[429] RESOURCE_EXHAUSTED: quota exceeded')],
  ])('quota errors (%j) are reported as quota', async (err) => {
    const e = await reason(createGeminiClassifier(vi.fn().mockRejectedValue(err))(paragraphs));
    expect(e!.reason).toBe('quota');
  });

  test('network failures are reported as network', async () => {
    const e = await reason(createGeminiClassifier(vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))(paragraphs));
    expect(e!.reason).toBe('network');
  });

  test.each([
    [new Error('Firebase AI Logic API has not been used in project or it is disabled')],
    [{ status: 403, message: 'PERMISSION_DENIED' }],
    [new Error('AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/p/models/m:generateContent: [401 ] Firebase App Check token is invalid.')],
    [new Error('AI: Error fetching from https://example/m:generateContent: [404 ] models/m is not found for API version v1beta')],
    [new Error('[400 ] API key not valid. Please pass a valid API key.')],
  ])('a service that is not enabled is reported as disabled', async (err) => {
    const e = await reason(createGeminiClassifier(vi.fn().mockRejectedValue(err))(paragraphs));
    expect(e!.reason).toBe('disabled');
  });

  test('an oversized document is refused without calling the model', async () => {
    const generate = ok();
    const many = Array.from({ length: MAX_PARAGRAPHS + 1 }, (_, index) => ({ index, text: 'x', style: '', bold: false }));
    expect((await reason(createGeminiClassifier(generate)(many)))!.reason).toBe('too-large');
    const long = [{ index: 0, text: 'y'.repeat(MAX_CHARS + 1), style: '', bold: false }];
    expect((await reason(createGeminiClassifier(generate)(long)))!.reason).toBe('too-large');
    expect(generate).not.toHaveBeenCalled();
  });
});

describe('toSchema', () => {
  test('builds the same SDK schema the label request used before it was generic', async () => {
    const { Schema } = await import('firebase/ai');
    const { toSchema } = await import('./gemini');
    const { buildClassifyRequest, LABELS } = await import('./classify');
    const old = Schema.array({
      items: Schema.object({
        properties: { i: Schema.integer(), label: Schema.enumString({ enum: LABELS }), cue: Schema.string() },
        optionalProperties: ['cue'],
      }),
    });
    const built = toSchema(buildClassifyRequest([]).schema as never);
    expect(JSON.parse(JSON.stringify(built))).toEqual(JSON.parse(JSON.stringify(old)));
  });

  test('handles the shot-list schema: an array of objects with a list of strings', async () => {
    const { toSchema } = await import('./gemini');
    const { buildBrollRequest } = await import('./broll');
    const json = JSON.stringify(toSchema(buildBrollRequest([]).schema as never));
    expect(json).toContain('shots');
    expect(json).toContain('"array"');
  });
});

describe('generateWithFallback', () => {
  const overloaded = () => Object.assign(new Error('[429 ] Gemini Developer API is overloaded. Please try again later.'), { customErrorData: { status: 429 } });

  test('uses the first model when it works', async () => {
    const run = vi.fn().mockResolvedValue('A');
    expect(await generateWithFallback(['main', 'lite'], run)).toBe('A');
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith('main');
  });

  test('moves to the next model when the first is overloaded (429)', async () => {
    const run = vi.fn().mockImplementation(async (m: string) => { if (m === 'main') throw overloaded(); return 'B'; });
    expect(await generateWithFallback(['main', 'lite'], run)).toBe('B');
    expect(run.mock.calls.map((c) => c[0])).toEqual(['main', 'lite']);
  });

  test('moves on for a 503 as well', async () => {
    const run = vi.fn().mockImplementation(async (m: string) => { if (m === 'main') throw Object.assign(new Error('[503 ] unavailable'), { customErrorData: { status: 503 } }); return 'C'; });
    expect(await generateWithFallback(['main', 'lite'], run)).toBe('C');
  });

  test('does not hide setup problems: a 403 is thrown straight away', async () => {
    const run = vi.fn().mockRejectedValue(Object.assign(new Error('[403 ] API key not valid'), { customErrorData: { status: 403 } }));
    await expect(generateWithFallback(['main', 'lite'], run)).rejects.toThrow('API key not valid');
    expect(run).toHaveBeenCalledTimes(1);
  });

  test('when every model is overloaded the last error is thrown', async () => {
    const run = vi.fn().mockRejectedValue(overloaded());
    await expect(generateWithFallback(['main', 'lite'], run)).rejects.toThrow(/overloaded/);
    expect(run).toHaveBeenCalledTimes(2);
  });
});
