export type CourseStatus = 'active' | 'queued' | 'done';

export interface Chapter {
  id: string;
  title: string;
  done: boolean;
}

export interface Course {
  id: string;
  title: string;
  status: CourseStatus;
  chapters: Chapter[];
  /** YYYY-MM-DD */
  deadline: string;
  createdAt: number;
  /** Where the lessons are (http/https). Opened by "Start". Optional, '' or missing = none. */
  url?: string;
}

export interface Session {
  id: string;
  courseId: string;
  chapterId: string | null;
  plannedMinutes: number;
  actualMinutes: number;
  completed: boolean;
  /** 1 (rough) to 5 (smooth) */
  feeling: number | null;
  /** YYYY-MM-DD, local date */
  date: string;
}

export interface ParkedThought {
  id: string;
  text: string;
  createdAt: number;
}

export interface Ladder {
  /** index into LADDER_STEPS */
  step: number;
  completedInRow: number;
  abandonedInRow: number;
}

export interface Settings {
  ifThenCue: string;
  /** One sentence, in the user's own words, on why they are studying. */
  reason: string;
}
