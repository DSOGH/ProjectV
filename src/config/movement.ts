// Player / bot movement tuning (meters, seconds).
export const MOVE = {
  run: 5.4,
  walk: 3.0,
  crouch: 2.0,
  /** Ground acceleration toward the wished speed (m/s^2). */
  accel: 48,
  /** Braking while actively pushing against the current velocity (counter-strafe): 5.4 m/s -> 0 in ~0.085 s. */
  decel: 64,
  /** Braking with no movement input (plain key release): slower than a counter-strafe on purpose. */
  friction: 36,
  /** Air control: small, so mid-air strafing barely redirects a jump. */
  airAccel: 4,
  gravity: 20,
  jumpVelocity: 6.1,
  standHeight: 1.8,
  crouchHeight: 1.25,
  eyeStand: 1.62,
  eyeCrouch: 1.1,
  halfWidth: 0.35,
  stepHeight: 0.45,
  /** Horizontal speed above which footsteps are audible (running). Walk and crouch stay silent. */
  footstepSpeed: 3.6,
  footstepInterval: 0.36,
  /** Distance (m) at which running footsteps fade out completely (audio + bot hearing). */
  footstepRange: 30,
  /** Tagging: getting hit slows you to `tagSlow` x speed, recovering linearly over `tagDuration` s. */
  tagDuration: 0.5,
  tagSlow: 0.28,
  /** Landing inaccuracy: seconds after touching down from a jump/fall during which extra error applies. */
  landPenalty: 0.35,
} as const;
