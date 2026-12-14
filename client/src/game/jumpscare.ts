/** Wrong-click streak → Victorian jumpscare flash */

export const JUMPSCARE_STREAK = 5;
export const JUMPSCARE_COOLDOWN_MS = 28_000;

export type ScareVoice = "female" | "male";

export type ScareCard = {
  image: string;
  voice: ScareVoice;
};

export const JUMPSCARE_CARDS: ScareCard[] = [
  { image: "/images/jumpscare/girl.jpg", voice: "female" },
  { image: "/images/jumpscare/woman.jpg", voice: "female" },
  { image: "/images/jumpscare/man.jpg", voice: "male" },
  { image: "/images/jumpscare/group.jpg", voice: "female" },
];

export function pickJumpscare(seed = Date.now()): ScareCard {
  return JUMPSCARE_CARDS[seed % JUMPSCARE_CARDS.length]!;
}

/** Warm browser cache so the scare image is instant with the scream. */
export function preloadJumpscareImages() {
  for (const card of JUMPSCARE_CARDS) {
    const img = new Image();
    img.decoding = "async";
    img.src = card.image;
  }
}
