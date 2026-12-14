export type PuzzleModalProps<TPayload = unknown, TSolution = unknown> = {
  payload: TPayload;
  solution: TSolution;
  onSolved: () => void;
  onClose: () => void;
  seed?: number;
};

export type MiniGameType =
  | "sliding_portrait"
  | "pipe_flow"
  | "cryptex"
  | "deduction_lock"
  | "organ_chime"
  | "gear_train"
  | "potion_balance"
  | "switchboard";

export type SlidingPortraitPayload = { n?: number; shuffleMoves?: number };
export type SlidingPortraitSolution = Record<string, never>;

export type PipeFlowPayload = { size?: 4 | 5 };
export type PipeFlowSolution = Record<string, never>;

export type CryptexPayload = { rings?: number };
export type CryptexSolution = { word: string };

export type DeductionLockPayload = Record<string, never>;
export type DeductionLockSolution = { code: number[] };

export type OrganChimePayload = { keys?: string[] };
export type OrganChimeSolution = { notes: string[] };

export type GearTrainPayload = Record<string, never>;
export type GearTrainSolution = { pegs: [number, number, number] };

export type PotionBalancePayload = { jugs: [number, number]; target: number };
export type PotionBalanceSolution = Record<string, never>;

export type SwitchboardPayload = { bits?: number };
export type SwitchboardSolution = { mask: number };