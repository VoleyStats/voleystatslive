import { describe, expect, it } from "vitest";
import { appPoint, courtBox, directionPoints, matchesOutcome } from "./courtGeometry";

// Caja de CourtMap.vue: W=320, H=600, M=24 → red y=300, colW≈90,67, rowH=92.
const b = courtBox(320, 600, 24);
const near = (p: { x: number; y: number } | null, x: number, y: number) => {
    expect(p).not.toBeNull();
    expect(p!.x).toBeCloseTo(x, 1);
    expect(p!.y).toBeCloseTo(y, 1);
};

describe("courtGeometry (vectores calculados con CourtGeometry.swift)", () => {
    it("subzonas del campo rival: A/B en la mitad de red, C/D en la de fondo (B-01)", () => {
        // Saque nuestro corto a la zona 6: pegado a la red dentro de la zona 6.
        const { from, to } = directionPoints("S1#6A", false, b);
        near(from, 250.67, 588);
        near(to, 182.67, 93);
        const deep = appPoint("6C", "rival", b)!;
        expect(to!.y).toBeGreaterThan(deep.y); // 6A más cerca de la red (abajo) que 6C
        // Zona 4 rival (delantera, a nuestra derecha): A pegada a la red.
        near(appPoint("4A", "rival", b), 273.33, 277);
        near(appPoint("4D", "rival", b), 273.33, 231);
    });

    it("bloqueo: B2 a la izquierda en ataque nuestro, como en las apps (B-03)", () => {
        near(directionPoints("4#B2", false, b).to, 69.33, 277);
        near(directionPoints("2#B4", false, b).to, 250.67, 277);
        near(directionPoints("3#B3", false, b).to, 160, 277);
    });

    it("red y fuera en ataque nuestro (sin girar)", () => {
        near(directionPoints("4#N4", false, b).to, 69.33, 300);
        near(directionPoints("4#OT1", false, b).to, 69.33, 12);
        near(directionPoints("4#OL1", false, b).to, 12, 70);
    });

    it("vista del rival: todo girado 180º, incluidos red, fuera y bloqueo (B-02)", () => {
        // Ataque rival desde su zona 2, largo por detrás de NUESTRO fondo:
        // el atacante abajo a la derecha y la caída arriba, tras nuestra línea.
        const long = directionPoints("2#OB2", true, b);
        near(long.from, 250.67, 346);
        near(long.to, 160, 12);
        // Fuera lateral junto a nuestra mitad: arriba en la vista girada.
        near(directionPoints("2#OL5", true, b).to, 308, 162);
        // Red y bloqueo nuestros.
        near(directionPoints("4#N4", true, b).to, 250.67, 300);
        near(directionPoints("4#B2", true, b).to, 69.33, 277);
        near(directionPoints("2#B4", true, b).to, 250.67, 277);
        // Caída en nuestra zona 1, mitad de fondo: arriba a la izquierda, lejos de la red.
        near(directionPoints("2#1C", true, b).to, 46.67, 47);
        // Saque rival desde su zona 1: abajo a la derecha.
        near(directionPoints("S1#6A", true, b).from, 250.67, 588);
    });

    it("simetría: una caída se dibuja igual para nuestro ataque y para el del rival", () => {
        for (const z of ["1", "2", "3", "4", "5", "6", "7", "8", "9"]) {
            for (const l of ["", "A", "B", "C", "D"]) {
                const ours = directionPoints(`4#${z}${l}`, false, b).to!;
                const theirs = directionPoints(`4#${z}${l}`, true, b).to!;
                expect(theirs.x).toBeCloseTo(ours.x, 6);
                expect(theirs.y).toBeCloseTo(ours.y, 6);
            }
        }
        // Red/fuera son absolutos en el marco de la app: el equivalente del
        // rival es el token espejado (OT1 nuestro = OB3 suyo, N4 = N2,
        // OL2 = OR5). El bloqueo conserva el nombre (zona de quien bloquea).
        const pairs: [string, string][] = [["OT1", "OB3"], ["OT2", "OB2"], ["N4", "N2"], ["N3", "N3"], ["OL2", "OR5"], ["OR1", "OL6"], ["B2", "B2"], ["B4", "B4"]];
        for (const [o, r] of pairs) {
            const ours = directionPoints(`4#${o}`, false, b).to!;
            const theirs = directionPoints(`4#${r}`, true, b).to!;
            expect(theirs.x).toBeCloseTo(ours.x, 6);
            expect(theirs.y).toBeCloseTo(ours.y, 6);
        }
    });

    it("tokens vacíos o desconocidos no se dibujan", () => {
        expect(directionPoints("-#6A", false, b).from).toBeNull();
        expect(directionPoints("4#-", false, b).to).toBeNull();
        expect(appPoint("X9", "own", b)).toBeNull();
    });

    it("blockout de 3 tramos: pasa por el bloqueo del que defiende", () => {
        const ours = directionPoints("4A#B2#OB1", false, b);
        near(ours.via, 69.33, 277);
        near(ours.to, 69.33, 588);
        const theirs = directionPoints("4A#B2#OT3", true, b);
        near(theirs.via, 69.33, 277);
        expect(directionPoints("4A#6B", false, b).via).toBeNull();
        expect(directionPoints("4A#9C#OB1", false, b).via).toBeNull();
    });

    it("filtro por resultado relativo al equipo que actúa", () => {
        expect(matchesOutcome(1, false, "point")).toBe(true);
        expect(matchesOutcome(2, false, "error")).toBe(true);
        expect(matchesOutcome(2, true, "point")).toBe(true);
        expect(matchesOutcome(0, true, "inplay")).toBe(true);
        expect(matchesOutcome(1, true, "point")).toBe(false);
        expect(matchesOutcome(undefined, false, "inplay")).toBe(true);
        expect(matchesOutcome(2, false, "all")).toBe(true);
    });

    it("ataque de la zona 2 a la zona 4 rival corta (y todas las combinaciones con subzona) siempre se resuelve", () => {
        const { from, to } = directionPoints("2B#4A", false, b);
        near(from, 273.33, 323);
        near(to, 273.33, 277);
        for (const rival of [false, true]) {
            for (const f of ["2", "2A", "2B", "2C", "2D"]) {
                for (const t of ["4", "4A", "4B", "4C", "4D"]) {
                    const d = directionPoints(`${f}#${t}`, rival, b);
                    expect(d.from).not.toBeNull();
                    expect(d.to).not.toBeNull();
                }
            }
        }
    });

    it("el bloqueo sale del centro de la franja de bloqueo (rowH/2 pegada a la red), también como origen", () => {
        near(appPoint("B3", "rival", b), 160, 277);
        near(appPoint("B3", "own", b), 160, 323);
        near(directionPoints("B2#6A", false, b).from, 250.67, 323);
    });
});
