import fs from 'node:fs';
import path from 'node:path';
import { readJsonFileSafe, writeJsonFileAtomic } from '../../lib/jsonFile.js';
import type { GeneratedNote } from '@knowledge-vault/shared';

const NOTES_FILE = path.resolve(process.cwd(), 'data', 'created-notes.json');

/**
 * Local JSON persistence for generated Markdown notes (`Make Notes`).
 */
export class CreatedNoteStore {
  private notes: GeneratedNote[];

  constructor() {
    this.notes = this.load();
  }

  private load(): GeneratedNote[] {
    const parsed = readJsonFileSafe<unknown>(NOTES_FILE, [], 'CreatedNoteStore');
    return Array.isArray(parsed) ? (parsed as GeneratedNote[]) : [];
  }

  private save(): void {
    writeJsonFileAtomic(NOTES_FILE, this.notes, true);
  }

  listAll(): GeneratedNote[] {
    return this.notes;
  }

  getById(noteId: string): GeneratedNote | undefined {
    return this.notes.find((n) => n.id === noteId);
  }

  upsert(note: GeneratedNote): GeneratedNote {
    this.notes = [note, ...this.notes.filter((n) => n.id !== note.id)];
    this.save();
    return note;
  }

  remove(noteId: string): boolean {
    const before = this.notes.length;
    this.notes = this.notes.filter((n) => n.id !== noteId);
    if (this.notes.length === before) return false;
    this.save();
    return true;
  }

  deleteByFolder(folderId: string): void {
    const before = this.notes.length;
    this.notes = this.notes.filter((n) => n.folderId !== folderId);
    if (this.notes.length !== before) {
      this.save();
    }
  }
}
