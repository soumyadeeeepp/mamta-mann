// ASHA day planner: orders home visits by clinical urgency, deadline and model risk, then fits them into
// the hours she actually has, including walking time between hamlets.
const TIER_W = { CRISIS: 100, RED: 30, AMBER: 8, GREEN: 1 };

export function planAshaDay({ tasks, mothers, now, budgetMin = 240, startPos = { x: 0, y: 0 }, walkKmh = 4 }) {
  const items = tasks.filter((t) => t.status !== 'done').map((t) => {
    const m = mothers[t.motherId];
    const hoursLeft = (t.dueAt - now) / 3600000;
    const urgency = hoursLeft <= 0 ? 3 : hoursLeft < 24 ? 2 : hoursLeft < 72 ? 1.4 : 1;
    const score = (TIER_W[t.tier] || 1) * urgency * (1 + (t.p || 0));
    return { ...t, mother: m, score, visitMin: t.tier === 'RED' || t.tier === 'CRISIS' ? 45 : 30 };
  }).sort((a, b) => b.score - a.score);
  const plan = [];
  let pos = startPos, used = 0;
  const left = [...items];
  while (left.length) {
    // Greedy: highest score first, but break near-ties (within 15%) by walking distance.
    const top = left[0].score;
    let pick = 0, bestD = Infinity;
    left.forEach((it, i) => {
      if (it.score < top * 0.85) return;
      const d = dist(pos, it.mother?.pos || pos);
      if (d < bestD) { bestD = d; pick = i; }
    });
    const it = left.splice(pick, 1)[0];
    const walk = Math.round((dist(pos, it.mother?.pos || pos) / walkKmh) * 60);
    if (used + walk + it.visitMin > budgetMin && plan.length && it.tier !== 'CRISIS') { it.deferred = true; plan.push(it); continue; }
    used += walk + it.visitMin;
    plan.push({ ...it, walkMin: walk, etaMin: used - it.visitMin });
    pos = it.mother?.pos || pos;
  }
  return { visits: plan.filter((p) => !p.deferred), deferred: plan.filter((p) => p.deferred), usedMin: used, budgetMin };
}

function dist(a, b) { return Math.hypot((a.x || 0) - (b.x || 0), (a.y || 0) - (b.y || 0)); }
