Renderer.onDraw(r => {
    r.grid(25);
});

const walls = {
    // a = all sides. l, r, u, d override a (inset from screen edges, in px).
    a: 50,

    get insets() {
        const a = walls.a || 0;
        return {
            l: walls.l ?? a,
            r: walls.r ?? a,
            u: walls.u ?? a,
            d: walls.d ?? a,
        };
    },

    get lines() {
        const { l, r, u, d } = walls.insets;
        const x0 = l, y0 = u, x1 = Renderer.width - r, y1 = Renderer.height - d;
        return [
            line(new P(x0, y0), new P(x1, y0)),   // top:    left -> right
            line(new P(x1, y0), new P(x1, y1)),   // right:  top -> bottom
            line(new P(x1, y1), new P(x0, y1)),   // bottom: right -> left
            line(new P(x0, y1), new P(x0, y0)),   // left:   bottom -> top
        ];
    },

    draw(renderer) {
        const { l, r, u, d } = walls.insets;
        const w = Renderer.width - l - r;
        const h = Renderer.height - u - d;

        renderer.rectTL(l, u, w, h, { fill: null, stroke: "#fff", lineWidth: 2 });
    }
};

Renderer.onDraw(walls.draw);