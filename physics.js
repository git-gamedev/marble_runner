const EPS = 1e-9;

class P {
    constructor(x, y) {
        this.x = x;
        this.y = y;
    }

    static add(p1, p2) { return new P(p1.x + p2.x, p1.y + p2.y); }
    static sub(p1, p2) { return new P(p1.x - p2.x, p1.y - p2.y); }
    static div(p1, p2) { return new P(p1.x / p2.x, p1.y / p2.y); }
    static mult(p1, p2) { return new P(p1.x * p2.x, p1.y * p2.y); }
    static dist(p1, p2) { return Math.sqrt((p1.x - p2.x) ** 2 + (p1.y - p2.y) ** 2); }
    static scale(p, s) { return new P(p.x * s, p.y * s); }
    static distSq(p1, p2) { return (p1.x - p2.x) ** 2 + (p1.y - p2.y) ** 2; }
    static dot(p1, p2) { return p1.x * p2.x + p1.y * p2.y; }
    static cross(p1, p2) { return p1.x * p2.y - p1.y * p2.x; }
    static len(p) { return Math.sqrt(p.x * p.x + p.y * p.y); }
    static lenSq(p) { return p.x * p.x + p.y * p.y; }
    static normalize(p) {
        const l = Math.sqrt(p.x * p.x + p.y * p.y);
        return l === 0 ? new P(0, 0) : new P(p.x / l, p.y / l);
    }
    static perp(p) { return new P(-p.y, p.x); }
    static neg(p) { return new P(-p.x, -p.y); }
}

const arc = ({
    origin = new P(0, 0), shadow = 'none', type = '3point',
    start, end,                       // 3point
    radius, startangle, endangle,     // 2angle
    ccw = true,
} = {}) => {
    let r, a0, a1;
    if (type === '3point') {
        if (!start || !end) throw new Error('arc 3point needs start and end');
        r  = P.dist(origin, start);
        a0 = Math.atan2(start.y - origin.y, start.x - origin.x);
        a1 = Math.atan2(end.y - origin.y, end.x - origin.x);
    } else if (type === '2angle') {
        if (radius === undefined) throw new Error('arc 2angle needs radius');
        r = radius; a0 = startangle; a1 = endangle;
    } else {
        throw new Error('unknown arc type: ' + type);
    }
    if (type === '2angle') {
        start = new P(origin.x + r * Math.cos(a0), origin.y + r * Math.sin(a0));
        end   = new P(origin.x + r * Math.cos(a1), origin.y + r * Math.sin(a1));
    }
    return { t: 'arc', type: 'arc', origin, r, a0, a1, start, end, ccw, shadow };
};

const line = ({
    type = '2point', shadow = 'none',
    start, end,                                    // 2point
    midpoint, angle = 0,
    boundleft = Infinity, boundright = Infinity,   // 2bound
} = {}) => {
    if (type === '2point') {
        if (!start || !end) throw new Error('line 2point needs start and end');
        const len = P.dist(start, end);
        if (len < EPS) throw new Error('zero-length line');
        return { t: 'line', type: 'line', origin: start, dir: P.scale(P.sub(end, start), 1 / len),
                 tMin: 0, tMax: len, start, end, shadow };
    }
    if (type === '2bound') {
        if (!midpoint) throw new Error('line 2bound needs midpoint');
        const dir = new P(Math.cos(angle), Math.sin(angle));
        const BIG = 1e9; // Infinity * 0 = NaN, so clamp the endpoints used by collision tests
        const lo = -Math.min(boundleft, BIG), hi = Math.min(boundright, BIG);
        return { t: 'line', type: 'line', origin: midpoint, dir,
                 tMin: -boundleft, tMax: boundright,
                 start: P.add(midpoint, P.scale(dir, lo)), end: P.add(midpoint, P.scale(dir, hi)), shadow };
    }
    throw new Error('unknown line type: ' + type);
};


const collision = {
    table: {},

    register(a, b, fn) {
        this.table[a + ':' + b] = fn;
        if (a !== b) {
            this.table[b + ':' + a] = (s2, s1) =>
                fn(s1, s2).map(c => ({ point: c.point, nA: c.nB, nB: c.nA }));
        }
    },

    check(s1, s2) {
        const fn = this.table[s1.type + ':' + s2.type];
        if (!fn) throw new Error(`No collision test for ${s1.type} vs ${s2.type}`);
        return fn(s1, s2);
    },
};

function isFullCircle(a) {
    const s = P.sub(a.start, a.origin);
    const e = P.sub(a.end, a.origin);
    return Math.abs(P.cross(s, e)) <= EPS * P.lenSq(s) && P.dot(s, e) > 0;
}

function inArc(a, p) {
    if (isFullCircle(a)) return true;

    const s = P.sub(a.start, a.origin);
    const e = P.sub(a.end, a.origin);
    const v = P.sub(p, a.origin);
    const tol = -EPS * P.lenSq(s);

    if (P.cross(s, e) >= 0) {
        return P.cross(s, v) >= tol && P.cross(v, e) >= tol;
    }
    return !(P.cross(e, v) > -tol && P.cross(v, s) > -tol);
}

function contactAt(A, B, p) {
    return {
        point: p,
        nA: P.normalize(P.sub(p, A.origin)),
        nB: P.normalize(P.sub(p, B.origin)),
    };
}


//Collission functions & registering
function arc2arc(A, B) {
    const r1 = P.dist(A.origin, A.start);
    const r2 = P.dist(B.origin, B.start);
    const d2 = P.distSq(A.origin, B.origin);

    if (d2 < EPS) {
        if (Math.abs(r1 - r2) > EPS) return [];
        const out = [];
        for (const p of [A.start, A.end]) if (inArc(B, p)) out.push(contactAt(A, B, p));
        for (const p of [B.start, B.end]) if (inArc(A, p)) out.push(contactAt(A, B, p));
        return out;
    }

    const d = Math.sqrt(d2);
    if (d > r1 + r2 + EPS || d < Math.abs(r1 - r2) - EPS) return [];

    const x = (r1 * r1 - r2 * r2 + d2) / (2 * d);
    const h = Math.sqrt(Math.max(0, r1 * r1 - x * x));

    const dir = P.scale(P.sub(B.origin, A.origin), 1 / d);
    const mid = P.add(A.origin, P.scale(dir, x));
    const side = P.scale(P.perp(dir), h);

    const candidates = h < EPS ? [mid] : [P.add(mid, side), P.sub(mid, side)];

    return candidates
        .filter(p => inArc(A, p) && inArc(B, p))
        .map(p => contactAt(A, B, p));
}

function line2line(L1, L2) {
    const r = P.sub(L1.end, L1.start);
    const s = P.sub(L2.end, L2.start);
    const qp = P.sub(L2.start, L1.start);

    const rs = P.cross(r, s);
    const scale = Math.sqrt(P.lenSq(r) * P.lenSq(s));
    if (scale === 0) return [];

    const nA = P.normalize(P.perp(r));
    const nB = P.normalize(P.perp(s));
    const contact = p => ({ point: p, nA, nB });

    // parallel
    if (Math.abs(rs) <= EPS * scale) {
        if (Math.abs(P.cross(qp, r)) > EPS * Math.sqrt(P.lenSq(r) * P.lenSq(qp))) return [];

        const rr = P.lenSq(r);
        const t0 = P.dot(qp, r) / rr;
        const t1 = P.dot(P.sub(L2.end, L1.start), r) / rr;
        const lo = Math.max(0, Math.min(t0, t1));
        const hi = Math.min(1, Math.max(t0, t1));
        if (lo > hi + EPS) return [];

        const at = t => P.add(L1.start, P.scale(r, t));
        return hi - lo < EPS ? [contact(at(lo))] : [contact(at(lo)), contact(at(hi))];
    }

    const t = P.cross(qp, s) / rs;
    const u = P.cross(qp, r) / rs;
    if (t < -EPS || t > 1 + EPS || u < -EPS || u > 1 + EPS) return [];

    return [contact(P.add(L1.start, P.scale(r, t)))];
}

function arc2line(A, L) {
    const r = P.dist(A.origin, A.start);
    const d = P.sub(L.end, L.start);
    const dd = P.lenSq(d);
    if (dd === 0) return [];

    const t0 = P.dot(P.sub(A.origin, L.start), d) / dd;
    const closest = P.add(L.start, P.scale(d, t0));
    const dist2 = P.distSq(closest, A.origin);

    if (dist2 > r * r + EPS) return [];

    const h = Math.sqrt(Math.max(0, r * r - dist2));
    const dt = h / Math.sqrt(dd);
    const ts = h < EPS ? [t0] : [t0 - dt, t0 + dt];

    const nB = P.normalize(P.perp(d));

    return ts
        .filter(t => t >= -EPS && t <= 1 + EPS)
        .map(t => P.add(L.start, P.scale(d, t)))
        .filter(p => inArc(A, p))
        .map(p => ({
            point: p,
            nA: P.normalize(P.sub(p, A.origin)),
            nB,
        }));
}

// TODO (shadow-variant collision tests, not written yet):
// sarc2sarc, sline2sline, sarc2arc, sarc2line, sarc2sline, sline2arc, sline2line




collision.register('arc', 'arc', arc2arc);
collision.register('line', 'line', line2line);
collision.register('arc', 'line', arc2line);

// ---- Public API ----------------------------------------------------------
// Everything above is also a plain global, but this gives other scripts one
// stable object to depend on:  const { P, arc, line, collision } = Physics;
window.Physics = {
    EPS,
    P,                                  // vector helpers
    arc, line,                          // shape constructors
    collision,                          // .register(a, b, fn), .check(s1, s2), .table
    inArc, isFullCircle, contactAt,     // helpers
    arc2arc, arc2line, line2line,       // raw collision tests
};