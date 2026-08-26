export type FieldErrors = Record<string, string[] | undefined>

export type ActionState<T> =
  | { ok: true; data: T }
  | { ok: false; error?: string; fieldErrors?: FieldErrors }
