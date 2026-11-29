'use client';

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { applyOutcome, initialLadder, normalizeUrl, toDateStr } from './logic';
import { serverStorage } from './serverStorage';
import type { Course, Ladder, ParkedThought, Session, Settings } from './types';

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

interface State {
  courses: Course[];
  sessions: Session[];
  thoughts: ParkedThought[];
  ladder: Ladder;
  settings: Settings;
  swapLog: { at: number; fromId: string; toId: string; reason: string }[];

  addCourse: (input: { title: string; chapters: string[]; deadline: string; url?: string }) => string;
  /** Returns false (and changes nothing) when the link is not a valid http(s) address. */
  setCourseUrl: (courseId: string, url: string) => boolean;
  toggleChapter: (courseId: string, chapterId: string) => void;
  removeCourse: (courseId: string) => void;
  /** Swap the active course for a queued one. A reason is required by the UI. */
  swapActive: (toId: string, reason: string) => void;
  recordSession: (input: {
    courseId: string;
    chapterId: string | null;
    plannedMinutes: number;
    actualMinutes: number;
    completed: boolean;
    feeling: number | null;
    markChapterDone: boolean;
  }) => void;
  park: (text: string) => void;
  removeThought: (id: string) => void;
  setIfThenCue: (text: string) => void;
  setReason: (text: string) => void;
  exportJson: () => string;
  importJson: (json: string) => boolean;
}

/** If the active course is gone or finished, promote the oldest queued course. */
function ensureActive(courses: Course[]): Course[] {
  if (courses.some((c) => c.status === 'active')) return courses;
  const next = courses
    .filter((c) => c.status === 'queued')
    .sort((a, b) => a.createdAt - b.createdAt)[0];
  if (!next) return courses;
  return courses.map((c) => (c.id === next.id ? { ...c, status: 'active' as const } : c));
}

function settleFinished(courses: Course[]): Course[] {
  const settled = courses.map((c) =>
    c.status === 'active' && c.chapters.length > 0 && c.chapters.every((ch) => ch.done)
      ? { ...c, status: 'done' as const }
      : c,
  );
  return ensureActive(settled);
}

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      courses: [],
      sessions: [],
      thoughts: [],
      ladder: initialLadder,
      settings: { ifThenCue: '', reason: '' },
      swapLog: [],

      addCourse: ({ title, chapters, deadline, url }) => {
        const id = uid();
        set((s) => {
          const hasActive = s.courses.some((c) => c.status === 'active');
          const course: Course = {
            id,
            title: title.trim(),
            deadline,
            url: (url && normalizeUrl(url)) || '',
            createdAt: Date.now(),
            status: hasActive ? 'queued' : 'active',
            chapters: chapters
              .map((t) => t.trim())
              .filter(Boolean)
              .map((t) => ({ id: uid(), title: t, done: false })),
          };
          return { courses: [...s.courses, course] };
        });
        return id;
      },

      setCourseUrl: (courseId, url) => {
        const clean = normalizeUrl(url);
        if (clean === null) return false;
        set((s) => ({ courses: s.courses.map((c) => (c.id === courseId ? { ...c, url: clean } : c)) }));
        return true;
      },

      toggleChapter: (courseId, chapterId) =>
        set((s) => ({
          courses: settleFinished(
            s.courses.map((c) =>
              c.id !== courseId
                ? c
                : {
                    ...c,
                    chapters: c.chapters.map((ch) =>
                      ch.id === chapterId ? { ...ch, done: !ch.done } : ch,
                    ),
                  },
            ),
          ),
        })),

      removeCourse: (courseId) =>
        set((s) => ({ courses: ensureActive(s.courses.filter((c) => c.id !== courseId)) })),

      swapActive: (toId, reason) =>
        set((s) => {
          const from = s.courses.find((c) => c.status === 'active');
          return {
            courses: s.courses.map((c) => {
              if (c.id === toId) return { ...c, status: 'active' as const };
              if (from && c.id === from.id) return { ...c, status: 'queued' as const };
              return c;
            }),
            swapLog: [
              ...s.swapLog,
              { at: Date.now(), fromId: from?.id ?? '', toId, reason: reason.trim() },
            ],
          };
        }),

      recordSession: (input) =>
        set((s) => {
          const session: Session = {
            id: uid(),
            courseId: input.courseId,
            chapterId: input.chapterId,
            plannedMinutes: input.plannedMinutes,
            actualMinutes: input.actualMinutes,
            completed: input.completed,
            feeling: input.feeling,
            date: toDateStr(),
          };
          let courses = s.courses;
          if (input.markChapterDone && input.chapterId) {
            courses = settleFinished(
              courses.map((c) =>
                c.id !== input.courseId
                  ? c
                  : {
                      ...c,
                      chapters: c.chapters.map((ch) =>
                        ch.id === input.chapterId ? { ...ch, done: true } : ch,
                      ),
                    },
              ),
            );
          }
          return {
            sessions: [...s.sessions, session],
            ladder: applyOutcome(s.ladder, input.completed),
            courses,
          };
        }),

      park: (text) => {
        const t = text.trim();
        if (!t) return;
        set((s) => ({
          thoughts: [{ id: uid(), text: t, createdAt: Date.now() }, ...s.thoughts],
        }));
      },

      removeThought: (id) => set((s) => ({ thoughts: s.thoughts.filter((t) => t.id !== id) })),

      setIfThenCue: (text) => set((s) => ({ settings: { ...s.settings, ifThenCue: text } })),

      setReason: (text) => set((s) => ({ settings: { ...s.settings, reason: text.trim().slice(0, 140) } })),

      exportJson: () => {
        const { courses, sessions, thoughts, ladder, settings, swapLog } = get();
        return JSON.stringify({ v: 1, courses, sessions, thoughts, ladder, settings, swapLog }, null, 2);
      },

      importJson: (json) => {
        try {
          const d = JSON.parse(json);
          if (!d || d.v !== 1 || !Array.isArray(d.courses)) return false;
          set({
            courses: d.courses,
            sessions: d.sessions ?? [],
            thoughts: d.thoughts ?? [],
            ladder: d.ladder ?? initialLadder,
            // Older exports have no `reason`; fill defaults so the UI never sees undefined.
            settings: { ifThenCue: '', reason: '', ...(d.settings ?? {}) },
            swapLog: d.swapLog ?? [],
          });
          return true;
        } catch {
          return false;
        }
      },
    }),
    {
      name: 'one-thing-v1',
      // The source of truth is the local SQLite database behind /api/state.
      storage: createJSONStorage(() => serverStorage),
      // Save data only, never the action functions.
      partialize: (s) => ({
        courses: s.courses,
        sessions: s.sessions,
        thoughts: s.thoughts,
        ladder: s.ladder,
        settings: s.settings,
        swapLog: s.swapLog,
      }),
      skipHydration: true, // rehydrated on the client once the page is mounted
    },
  ),
);
