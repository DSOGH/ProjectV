// Player / bot movement tuning (meters, seconds).
export const MOVE = {
  run: 5.4,
  walk: 2.9,
  crouch: 2.0,
  accel: 48,
  decel: 64,
  airAccel: 9,
  gravity: 20,
  jumpVelocity: 6.1,
  standHeight: 1.8,
  crouchHeight: 1.25,
  eyeStand: 1.62,
  eyeCrouch: 1.1,
  halfWidth: 0.35,
  stepHeight: 0.45,
  /** Horizontal speed above which footsteps are audible (running). */
  footstepSpeed: 3.6,
  footstepInterval: 0.36,
} as const;
