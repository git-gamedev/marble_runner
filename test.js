/* test.js — tests the Physics API (physics.js) and draws each case, animated.
   Static pass/fail (green/red) is evaluated at each case's baseline layout.
   Live: shape B drifts around its baseline every frame, and contacts, normals
   and the live contact count update in real time. Each frame also checks
   invariants (finite values, check(a,b) and check(b,a) agree on count) and
   flags any violation. Summary is also logged to the console. */
(function () {
  "use strict";
  const { P, arc, line, collision, EPS } = Physics;
  const A = (x, y) => new P(x, y);
  const circ = (origin, start) => arc({ origin, start, end: start }); // start == end -> full circle

  // Each case builds its shapes around (cx, cy). Shape B is shifted by d = {x, y}.
  // `expect` = number of contacts at the baseline (d = 0).
  const cases = [
    { name: "circle x circle (2 pts)", expect: 2, make: (cx, cy, d) => [
        circ(A(cx - 20, cy), A(cx + 20, cy)),
        circ(A(cx + 20 + d.x, cy + d.y), A(cx + 60 + d.x, cy + d.y))] },
    { name: "circles tangent (1 pt)", expect: 1, make: (cx, cy, d) => [
        circ(A(cx - 40, cy), A(cx, cy)),
        circ(A(cx + 40 + d.x, cy + d.y), A(cx + 80 + d.x, cy + d.y))] },
    { name: "concentric (0 pts)", expect: 0, make: (cx, cy, d) => [
        circ(A(cx, cy), A(cx + 40, cy)),
        circ(A(cx + d.x, cy + d.y), A(cx + 20 + d.x, cy + d.y))] },
    { name: "circle x line (2 pts)", expect: 2, make: (cx, cy, d) => [
        circ(A(cx, cy), A(cx + 40, cy)),
        line({ start: A(cx - 60 + d.x, cy + 20 + d.y), end: A(cx + 60 + d.x, cy + 20 + d.y) })] },
    { name: "circle x line miss (0)", expect: 0, make: (cx, cy, d) => [
        circ(A(cx, cy), A(cx + 30, cy)),
        line({ start: A(cx - 60 + d.x, cy + 50 + d.y), end: A(cx + 60 + d.x, cy + 50 + d.y) })] },
    { name: "half arc x line (2 pts)", expect: 2, make: (cx, cy, d) => [
        arc({ type: "2angle", origin: A(cx, cy), radius: 50, startangle: -Math.PI / 2, endangle: Math.PI / 2 }),
        line({ start: A(cx + 25 + d.x, cy - 70 + d.y), end: A(cx + 25 + d.x, cy + 70 + d.y) })] },
    { name: "half arc x line, wrong side (0)", expect: 0, make: (cx, cy, d) => [
        arc({ type: "2angle", origin: A(cx, cy), radius: 50, startangle: -Math.PI / 2, endangle: Math.PI / 2 }),
        line({ start: A(cx - 25 + d.x, cy - 70 + d.y), end: A(cx - 25 + d.x, cy + 70 + d.y) })] },
    { name: "line x line cross (1 pt)", expect: 1, make: (cx, cy, d) => [
        line({ start: A(cx - 50, cy - 40), end: A(cx + 50, cy + 40) }),
        line({ start: A(cx - 50 + d.x, cy + 40 + d.y), end: A(cx + 50 + d.x, cy - 40 + d.y) })] },
    { name: "line x line collinear (2 pts)", expect: 2, make: (cx, cy, d) => [
        line({ start: A(cx - 60, cy), end: A(cx + 20, cy) }),
        line({ start: A(cx - 20 + d.x, cy + d.y), end: A(cx + 60 + d.x, cy + d.y) })] },
    { name: "line x line apart (0)", expect: 0, make: (cx, cy, d) => [
        line({ start: A(cx - 50, cy - 20), end: A(cx + 50, cy - 20) }),
        line({ start: A(cx - 50 + d.x, cy + 20 + d.y), end: A(cx + 50 + d.x, cy + 20 + d.y) })] },
  ];

  // Non-visual checks
  const extra = [];
  const ok = (name, pass) => extra.push({ name, pass: !!pass });

  const c = circ(A(0, 0), A(10, 0));
  const l = line({ start: A(-20, 3), end: A(20, 3) });
  const fwd = collision.check(c, l), rev = collision.check(l, c);
  ok("registry: arc/line and line/arc same contact count", fwd.length === rev.length && fwd.length === 2);
  ok("registry: reversed order swaps normals",
     Math.abs(fwd[0].nB.x - rev[0].nA.x) < EPS && Math.abs(fwd[0].nB.y - rev[0].nA.y) < EPS);
  ok("registry: unknown pair throws", (() => { try { collision.check({ type: "blob" }, c); return false; } catch { return true; } })());
  ok("2angle arc has start/end", (() => { const a = arc({ type: "2angle", origin: A(0, 0), radius: 5, startangle: 0, endangle: Math.PI / 2 });
                                         return Math.abs(a.start.x - 5) < EPS && Math.abs(a.end.y - 5) < EPS; })());
  ok("2bound line with Infinity bounds has finite ends", (() => { const L = line({ type: "2bound", midpoint: A(0, 0), angle: 0 });
                                                                  return Number.isFinite(L.start.x) && Number.isFinite(L.end.y); })());
  ok("custom shape can be registered", (() => {
    collision.register("dot", "dot", (a, b) => (a.x === b.x && a.y === b.y ? [{ point: A(a.x, a.y), nA: A(0, 1), nB: A(0, -1) }] : []));
    return collision.check({ type: "dot", x: 1, y: 2 }, { type: "dot", x: 1, y: 2 }).length === 1;
  })());

  // Layout + static run (baseline, d = 0)
  const COLS = 4, W = 230, H = 180, X0 = 120, Y0 = 110;
  const ZERO = { x: 0, y: 0 };
  const finiteContacts = cs => cs.every(k => [k.point.x, k.point.y, k.nA.x, k.nA.y, k.nB.x, k.nB.y].every(Number.isFinite));

  const runs = cases.map((tc, i) => {
    const cx = X0 + (i % COLS) * W, cy = Y0 + Math.floor(i / COLS) * H;
    const shapes = tc.make(cx, cy, ZERO);
    let contacts = [], err = null;
    try { contacts = collision.check(shapes[0], shapes[1]); } catch (e) { err = e; }
    const pass = !err && finiteContacts(contacts) && contacts.length === tc.expect;
    return { tc, i, cx, cy, pass, live: { shapes, contacts, count: contacts.length, bad: null }, warned: false };
  });

  const total = runs.length + extra.length;
  const passed = runs.filter(r => r.pass).length + extra.filter(e => e.pass).length;
  runs.filter(r => !r.pass).forEach(r => console.error("FAIL", r.tc.name, "got", r.live.count));
  extra.filter(e => !e.pass).forEach(e => console.error("FAIL", e.name));
  console.log(`physics tests: ${passed}/${total} passed`);

  // Animation: shape B drifts on a smooth looping path (different phase/speed per case).
  const AMP = 28;
  const offsetFor = (i, t) => ({
    x: AMP * Math.sin(t * (0.9 + 0.07 * i) + i),
    y: AMP * Math.cos(t * (0.7 + 0.05 * i) + i * 1.7),
  });

  let anomalies = 0;
  const step = (t) => {
    for (const run of runs) {
      const d = offsetFor(run.i, t);
      const shapes = run.tc.make(run.cx, run.cy, d);
      let contacts = [], bad = null;
      try {
        contacts = collision.check(shapes[0], shapes[1]);
        if (!finiteContacts(contacts)) bad = "non-finite contact";
        else if (collision.check(shapes[1], shapes[0]).length !== contacts.length) bad = "check(a,b) != check(b,a)";
      } catch (e) { bad = "threw: " + e.message; }
      if (bad) {
        anomalies++;
        if (!run.warned) { run.warned = true; console.warn("LIVE ANOMALY", run.tc.name, bad, "d =", d); }
      }
      run.live = { shapes, contacts, count: contacts.length, bad };
    }
  };

  const drawShape = (r, s, color) => {
    if (s.type === "arc") {
      const a1 = Physics.isFullCircle(s) ? s.a0 + Math.PI * 2 : s.a1;
      r.arc(s.origin.x, s.origin.y, s.r, s.a0, a1, { stroke: color, lineWidth: 2 });
    } else {
      r.line(s.start.x, s.start.y, s.end.x, s.end.y, { stroke: color, lineWidth: 2 });
    }
  };

  Renderer.onDraw(r => {
    const t = performance.now() / 1000;
    step(t);

    r.text(`Physics tests: ${passed}/${total} passed`, 20, 30, { size: 14, fill: passed === total ? "#6f6" : "#f66" });
    r.text("shape A = blue, shape B = yellow (moving), contact = white, nA = orange, nB = green", 20, 48, { size: 11 });
    r.text(`live invariant violations: ${anomalies}`, 20, 64, { size: 11, fill: anomalies ? "#f66" : "#8a8" });

    for (const run of runs) {
      const { shapes, contacts, count, bad } = run.live;
      drawShape(r, shapes[0], "#6cf");
      drawShape(r, shapes[1], "#fc6");
      for (const k of contacts) {
        r.arrow(k.point.x, k.point.y, k.point.x + k.nA.x * 22, k.point.y + k.nA.y * 22, { stroke: "#f96" });
        r.arrow(k.point.x, k.point.y, k.point.x + k.nB.x * 22, k.point.y + k.nB.y * 22, { stroke: "#6f9" });
        r.circle(k.point.x, k.point.y, 3, { fill: "#fff" });
      }
      r.text(`${run.pass ? "PASS" : "FAIL"} ${run.tc.name}  [base ${run.tc.expect}]`,
             run.cx - 90, run.cy + 80, { size: 11, fill: run.pass ? "#6f6" : "#f66" });
      r.text(`live: ${count} contact${count === 1 ? "" : "s"}${bad ? "  ! " + bad : ""}`,
             run.cx - 90, run.cy + 95, { size: 11, fill: bad ? "#f66" : "#aaa" });
    }

    extra.forEach((e, i) =>
      r.text(`${e.pass ? "PASS" : "FAIL"} ${e.name}`, 20, Y0 + 3 * H - 40 + i * 16, { size: 11, fill: e.pass ? "#6f6" : "#f66" }));
  });
})();