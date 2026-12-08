import { describe, expect, it } from 'vitest'
import {
  toExercise,
  toPreviousSet,
  toWorkoutExercise,
  toWorkoutSession,
  toWorkoutSet,
  type ExerciseSource,
  type PreviousSetRow,
  type WorkoutExerciseSource,
  type WorkoutSessionSource,
  type WorkoutSetSource,
} from './domain'

const benchPress: ExerciseSource = {
  id: 'ex-bench',
  name: 'Bench Press',
  category: 'weight_training',
  tracking_type: 'weighted',
  is_custom: false,
}

const pushUp: ExerciseSource = {
  id: 'ex-pushup',
  name: 'Push-up',
  category: 'calisthenics',
  tracking_type: 'bodyweight',
  is_custom: true,
}

describe('toExercise', () => {
  it('memetakan snake_case ke camelCase', () => {
    expect(toExercise(benchPress)).toEqual({
      id: 'ex-bench',
      name: 'Bench Press',
      category: 'weight_training',
      trackingType: 'weighted',
      isCustom: false,
    })
  })

  it('mempertahankan kategori calisthenics dan status custom', () => {
    const result = toExercise(pushUp)
    expect(result.category).toBe('calisthenics')
    expect(result.trackingType).toBe('bodyweight')
    expect(result.isCustom).toBe(true)
  })
})

describe('toWorkoutSet', () => {
  it('memetakan set_number menjadi setNumber', () => {
    const source: WorkoutSetSource = {
      id: 'set-1',
      set_number: 3,
      reps: 10,
      weight: 60,
    }
    expect(toWorkoutSet(source)).toEqual({
      id: 'set-1',
      setNumber: 3,
      reps: 10,
      weight: 60,
    })
  })
})

describe('toWorkoutExercise', () => {
  const unsorted: WorkoutExerciseSource = {
    id: 'we-1',
    exercise_order: 1,
    exercises: benchPress,
    workout_sets: [
      { id: 'set-b', set_number: 2, reps: 8, weight: 25 },
      { id: 'set-a', set_number: 1, reps: 10, weight: 20 },
      { id: 'set-c', set_number: 3, reps: 6, weight: 30 },
    ],
  }

  it('menangani nested exercise dan set', () => {
    const result = toWorkoutExercise(unsorted)
    expect(result.exerciseId).toBe('ex-bench')
    expect(result.exercise).toEqual(toExercise(benchPress))
    expect(result.sets).toHaveLength(3)
    expect(result.sets[0]).toEqual({ id: 'set-a', setNumber: 1, reps: 10, weight: 20 })
  })

  it('mengurutkan set berdasarkan setNumber', () => {
    const numbers = toWorkoutExercise(unsorted).sets.map((s) => s.setNumber)
    expect(numbers).toEqual([1, 2, 3])
  })

  it('mempertahankan order dari exercise_order', () => {
    expect(toWorkoutExercise(unsorted).order).toBe(1)
  })
})

describe('toWorkoutSession', () => {
  const unsorted: WorkoutSessionSource = {
    id: 'sess-1',
    name: 'Push Day',
    workout_date: '2026-12-05',
    notes: 'Fokus form',
    workout_exercises: [
      {
        id: 'we-2',
        exercise_order: 2,
        exercises: pushUp,
        workout_sets: [{ id: 'set-1', set_number: 1, reps: 12, weight: 0 }],
      },
      {
        id: 'we-1',
        exercise_order: 1,
        exercises: benchPress,
        workout_sets: [
          { id: 'set-2', set_number: 2, reps: 8, weight: 25 },
          { id: 'set-1', set_number: 1, reps: 10, weight: 20 },
        ],
      },
    ],
  }

  it('menangani nested session -> exercise -> set', () => {
    const result = toWorkoutSession(unsorted)
    expect(result.id).toBe('sess-1')
    expect(result.name).toBe('Push Day')
    expect(result.workoutDate).toBe('2026-12-05')
    expect(result.exercises).toHaveLength(2)
    expect(result.exercises[0].exercise?.name).toBe('Bench Press')
    expect(result.exercises[0].sets.map((s) => s.setNumber)).toEqual([1, 2])
    expect(result.exercises[1].exercise?.name).toBe('Push-up')
  })

  it('mengurutkan exercise berdasarkan order', () => {
    const orders = toWorkoutSession(unsorted).exercises.map((e) => e.order)
    expect(orders).toEqual([1, 2])
  })

  it('mempertahankan notes null', () => {
    const result = toWorkoutSession({ ...unsorted, notes: null })
    expect(result.notes).toBeNull()
  })
})

describe('toPreviousSet', () => {
  it('memetakan hasil RPC get_previous_sets', () => {
    const row: PreviousSetRow = {
      session_id: 'sess-9',
      workout_date: '2026-11-30',
      set_number: 2,
      reps: 8,
      weight: 25,
    }
    expect(toPreviousSet(row)).toEqual({
      sessionId: 'sess-9',
      workoutDate: '2026-11-30',
      setNumber: 2,
      reps: 8,
      weight: 25,
    })
  })
})
