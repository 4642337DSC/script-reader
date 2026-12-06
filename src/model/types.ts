export type ShotTag = 'wide' | 'medium' | 'closeup' | 'voiceover';

export interface Section {
  id: string; text: string; location: string | null; done: boolean; updatedAt: number;
  /** The source paragraph exactly as imported; re-import matches on this, not on the (editable) text. */
  originalText?: string;
  /** A place suggested by a filming cue; never applied as a real location automatically. */
  suggestedLocation?: string | null;
  /** How this card is shot: wide, medium, close-up, or voiceover. Absent = not tagged. */
  tag?: ShotTag;
}
/** One shot on a video's B-roll checklist. */
export interface BrollItem { id: string; text: string; done: boolean; updatedAt: number; originalText?: string }

export interface Video {
  id: string; title: string; sections: Section[];
  group?: string | null; notes?: string; originalTitle?: string; originalNotes?: string;
  broll?: BrollItem[];
  /** Set once the one-card-per-paragraph split has been applied (or the user joined cards), so it is never redone. */
  sentencesSplit?: boolean;
}
export interface ScriptDoc { fileId: string; name: string; videos: Video[]; orphans: Section[]; updatedAt: number }
export interface ParsedVideo { title: string; paragraphs: string[] }

export interface ImportedParagraph { source: string; text: string; suggestedLocation?: string | null }
export interface ImportedVideo { title: string; group: string | null; notes: string; paragraphs: ImportedParagraph[]; /** B-roll shots found in the filming notes */ broll?: string[] }
