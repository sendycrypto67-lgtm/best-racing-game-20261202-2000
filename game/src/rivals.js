// Ember Ridge Grand Prix: the rival drivers. Each one chases a point on
// the racing line ahead of it, brakes for the bend it can see coming, and
// runs a lane of its own so the three cars do not stack up. The field
// stays close because a rival far behind the player gains a little pace
// and one far ahead gives a little back — never enough to hand out a win.
import { RUBBER_BAND_BOOST, RUBBER_BAND_GAP } from './config.js';
import { angleDiff } from './car.js';
import { curvatureAhead, pointAhead } from './track.js';

// How fast a rival may go into a bend: the sharper the road ahead, the
// slower. `nerve` is the driver's courage — Nova brakes latest.
function cornerSpeed(rival, bend) {
  const base = rival.topSpeed * rival.nerve;
  return base * (1 - bend * 0.55);
}

// One rival's drive for this frame: steer, throttle, brake.
export function driveRival(rival, track, player, dt) {
  void dt;
  const speed = Math.hypot(rival.vx, rival.vy);
  const lookAhead = 130 + speed * 0.55;
  const target = pointAhead(track, rival.sampleIndex, lookAhead);
  // Each driver holds its own lane, offset from the centerline.
  const edge = track.points[target.index];
  const after = track.points[(target.index + 1) % track.count];
  const dx = after.x - edge.x;
  const dy = after.y - edge.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const aimX = target.x + nx * rival.lane;
  const aimY = target.y + ny * rival.lane;

  const wantAngle = Math.atan2(aimY - rival.y, aimX - rival.x);
  const diff = angleDiff(wantAngle, rival.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.2));

  const bend = curvatureAhead(track, rival.sampleIndex, 260);
  let top = cornerSpeed(rival, bend);
  // Rubber-banding against the player, capped small so the race is
  // still won on the road.
  const gap = player ? player.progress - rival.progress : 0;
  if (gap > RUBBER_BAND_GAP) top *= 1 + RUBBER_BAND_BOOST;
  else if (gap < -RUBBER_BAND_GAP) top *= 1 - RUBBER_BAND_BOOST;

  const drive = { steer, throttle: 0, brake: false };
  if (speed < top) drive.throttle = 1;
  else if (speed > top * 1.04) drive.brake = true;
  // A rival that has spun itself around reverses out gently.
  if (Math.abs(diff) > 2.2 && speed < 60) {
    drive.throttle = 0;
    drive.brake = true;
  }
  return drive;
}
