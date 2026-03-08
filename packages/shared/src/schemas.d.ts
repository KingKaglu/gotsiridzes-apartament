import { z } from 'zod';
export declare const createTableSchema: z.ZodObject<{
    name: z.ZodString;
    maxPlayers: z.ZodNumber;
    startingStack: z.ZodNumber;
    smallBlind: z.ZodNumber;
    bigBlind: z.ZodNumber;
    actionTimeoutSec: z.ZodNumber;
    allowSpectators: z.ZodBoolean;
    allowRebuys: z.ZodBoolean;
}, "strip", z.ZodTypeAny, {
    name: string;
    maxPlayers: number;
    startingStack: number;
    smallBlind: number;
    bigBlind: number;
    actionTimeoutSec: number;
    allowSpectators: boolean;
    allowRebuys: boolean;
}, {
    name: string;
    maxPlayers: number;
    startingStack: number;
    smallBlind: number;
    bigBlind: number;
    actionTimeoutSec: number;
    allowSpectators: boolean;
    allowRebuys: boolean;
}>;
export declare const joinTableSchema: z.ZodObject<{
    tableCode: z.ZodString;
    displayName: z.ZodString;
}, "strip", z.ZodTypeAny, {
    tableCode: string;
    displayName: string;
}, {
    tableCode: string;
    displayName: string;
}>;
export declare const playerActionSchema: z.ZodObject<{
    tableId: z.ZodString;
    handId: z.ZodString;
    actionId: z.ZodString;
    action: z.ZodEnum<["fold", "check", "call", "bet", "raise", "all_in"]>;
    amount: z.ZodOptional<z.ZodNumber>;
}, "strip", z.ZodTypeAny, {
    tableId: string;
    handId: string;
    actionId: string;
    action: "fold" | "check" | "call" | "bet" | "raise" | "all_in";
    amount?: number | undefined;
}, {
    tableId: string;
    handId: string;
    actionId: string;
    action: "fold" | "check" | "call" | "bet" | "raise" | "all_in";
    amount?: number | undefined;
}>;
export type CreateTableInput = z.infer<typeof createTableSchema>;
export type JoinTableInput = z.infer<typeof joinTableSchema>;
export type PlayerActionInput = z.infer<typeof playerActionSchema>;
