import { z } from 'zod';

const blindScheduleSchema = z
  .object({
    everyHands: z.number().int().min(1).max(100),
    increasePercent: z.number().int().min(1).max(200),
  })
  .nullable();

export const createTableSchema = z
  .object({
    name: z.string().min(2).max(50),
    maxPlayers: z.number().int().min(2).max(10),
    startingStack: z.number().int().min(100),
    smallBlind: z.number().int().min(1),
    bigBlind: z.number().int().min(2),
    actionTimeoutSec: z.number().int().min(5).max(120),
    allowSpectators: z.boolean(),
    allowRebuys: z.boolean(),
    blindIncreaseSchedule: blindScheduleSchema.default(null),
  })
  .superRefine((value, ctx) => {
    if (value.bigBlind < value.smallBlind) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Big blind must be >= small blind',
        path: ['bigBlind'],
      });
    }
  });

export const joinTableSchema = z.object({
  tableCode: z.string().length(6),
  displayName: z.string().min(2).max(24),
  reconnectToken: z.string().min(10).optional(),
});

export const leaveTableSchema = z.object({
  tableId: z.string().uuid(),
});

export const playerActionSchema = z.object({
  tableId: z.string().uuid(),
  handId: z.string(),
  actionId: z.string(),
  action: z.enum(['fold', 'check', 'call', 'bet', 'raise', 'all_in']),
  amount: z.number().int().nonnegative().optional(),
});

export const rebuySchema = z.object({
  tableId: z.string().uuid(),
  amount: z.number().int().positive().max(1000000),
});

export const chatMessageSchema = z.object({
  tableId: z.string().uuid(),
  text: z.string().trim().min(1).max(240),
});

export type CreateTableInput = z.infer<typeof createTableSchema>;
export type JoinTableInput = z.infer<typeof joinTableSchema>;
export type LeaveTableInput = z.infer<typeof leaveTableSchema>;
export type PlayerActionInput = z.infer<typeof playerActionSchema>;
export type RebuyInput = z.infer<typeof rebuySchema>;
export type ChatMessageInput = z.infer<typeof chatMessageSchema>;
