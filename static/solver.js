/* Решатель пятнашек: IDA* с эвристикой Walking Distance.
   Ищет оптимальное решение (weight = 1). Если за отведённый бюджет
   не успел — возвращает null, игра возьмёт запасной путь от сервера.
   weight > 1 — быстрый приближённый поиск. */
(function () {
    "use strict";
    var HI = 67108864; // 2^26: ключ = старшая половина * 2^26 + младшая
    var dist = null;
    var ABORT = {};

    function keyOf(w, er) {
        var lo = er, hi = 0, k;
        for (k = 0; k < 8; k++) lo |= w[k] << (3 * k + 2);
        for (k = 8; k < 16; k++) hi |= w[k] << (3 * (k - 8));
        return hi * HI + lo;
    }

    function buildTable() {
        dist = new Map();
        var goal = keyOf([4,0,0,0, 0,4,0,0, 0,0,4,0, 0,0,0,3], 3);
        var queue = [goal];
        dist.set(goal, 0);
        var head = 0;
        while (head < queue.length) {
            var v = queue[head++];
            var d = dist.get(v);
            var hi = Math.floor(v / HI), lo = v - hi * HI;
            var er = lo & 3;
            for (var t = 0; t < 2; t++) {
                var nr = er + (t === 0 ? -1 : 1);
                if (nr < 0 || nr > 3) continue;
                for (var j = 0; j < 4; j++) {
                    var cell = nr * 4 + j;
                    var digit = cell < 8 ? (lo >>> (3 * cell + 2)) & 7
                                         : (hi >>> (3 * (cell - 8))) & 7;
                    if (!digit) continue;
                    var nlo = lo, nhi = hi;
                    var addCell = er * 4 + j;
                    if (cell < 8) nlo -= 1 << (3 * cell + 2);
                    else nhi -= 1 << (3 * (cell - 8));
                    if (addCell < 8) nlo += 1 << (3 * addCell + 2);
                    else nhi += 1 << (3 * (addCell - 8));
                    nlo = (nlo & ~3) | nr;
                    var nk = nhi * HI + nlo;
                    if (!dist.has(nk)) { dist.set(nk, d + 1); queue.push(nk); }
                }
            }
        }
    }

    function keyFromBoard(board, transposed) {
        var w = [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];
        var er = 3, p, t, r, c, gr;
        for (p = 0; p < 16; p++) {
            t = board[p];
            r = p >> 2; c = p & 3;
            if (transposed) { r = p & 3; c = p >> 2; }
            if (t === 0) er = r;
            else {
                gr = transposed ? (t - 1) % 4 : (t - 1) >> 2;
                w[r * 4 + gr]++;
            }
        }
        return keyOf(w, er);
    }

    function moveKey(key, fromCell, toCell, newEr) {
        var hi = Math.floor(key / HI), lo = key - hi * HI;
        if (fromCell < 8) lo -= 1 << (3 * fromCell + 2);
        else hi -= 1 << (3 * (fromCell - 8));
        if (toCell < 8) lo += 1 << (3 * toCell + 2);
        else hi += 1 << (3 * (toCell - 8));
        lo = (lo & ~3) | newEr;
        return hi * HI + lo;
    }

    function dfs(board, empty, g, bound, prev, kv, kh, deadline, nodes, moves, weight) {
        nodes[0]++;
        if ((nodes[0] & 2047) === 0 && Date.now() > deadline) throw ABORT;
        var hv = dist.get(kv), hh = dist.get(kh);
        if (hv === undefined || hh === undefined) throw ABORT;
        var h = hv + hh;
        var f = g + weight * h;
        if (f > bound) return f;
        if (h === 0) return -1;
        var best = 1e9;
        var r0 = empty >> 2, c0 = empty & 3;
        var np, t, i, r, nkv, nkh;
        for (i = 0; i < 4; i++) {
            np = (i === 0 ? empty - 4 : i === 1 ? empty + 4 : i === 2 ? empty - 1 : empty + 1);
            if (np < 0 || np > 15 || np === prev) continue;
            if (i < 2 ? Math.abs((np >> 2) - r0) !== 1 : Math.abs((np & 3) - c0) !== 1) continue;
            t = board[np];
            if (i < 2) {
                nkv = moveKey(kv, (np >> 2) * 4 + ((t - 1) >> 2), r0 * 4 + ((t - 1) >> 2), np >> 2);
                nkh = kh;
            } else {
                nkh = moveKey(kh, (np & 3) * 4 + ((t - 1) % 4), c0 * 4 + ((t - 1) % 4), np & 3);
                nkv = kv;
            }
            board[empty] = t; board[np] = 0;
            moves.push(np);
            r = dfs(board, np, g + 1, bound, empty, nkv, nkh, deadline, nodes, moves, weight);
            if (r === -1) return -1;
            if (r < best) best = r;
            moves.pop();
            board[np] = t; board[empty] = 0;
        }
        return best;
    }

    function solve(startBoard, budgetMs, weight) {
        if (!dist) buildTable();
        weight = weight || 1;
        var board = startBoard.slice();
        var empty = board.indexOf(0);
        var kv = keyFromBoard(board, false), kh = keyFromBoard(board, true);
        var hv = dist.get(kv), hh = dist.get(kh);
        if (hv === undefined || hh === undefined) return null;
        var deadline = Date.now() + budgetMs;
        var nodes = [0], moves = [], r, bound = weight * (hv + hh);
        try {
            for (;;) {
                r = dfs(board, empty, 0, bound, -1, kv, kh, deadline, nodes, moves, weight);
                if (r === -1) return moves;
                bound = r;
            }
        } catch (e) {
            if (e !== ABORT) throw e;
            return null;
        }
    }

    window.Solver = { solve: solve };
})();
