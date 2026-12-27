import { describe, expect, it } from "vitest";
import { deriveRivalSubstitution, formatDorsal, previousOpponentRotation } from "./rivalSubstitution";

const A = ["1", "2", "3", "4", "5", "6"];

describe("deriveRivalSubstitution", () => {
    it("entra y sale", () => {
        expect(deriveRivalSubstitution(A, ["1", "2", "3", "4", "5", "12"])).toEqual({ ins: ["12"], outs: ["6"] });
    });
    it("varios cambios a la vez", () => {
        expect(deriveRivalSubstitution(A, ["9", "2", "3", "4", "5", "12"])).toEqual({ ins: ["9", "12"], outs: ["1", "6"] });
    });
    it("huecos vacíos no cuentan como dorsal", () => {
        expect(deriveRivalSubstitution(["", "2", "", "", "", ""], ["7", "2", "", "", "", ""])).toEqual({ ins: ["7"], outs: [] });
    });
    it("sin alineación anterior o inválida -> null", () => {
        expect(deriveRivalSubstitution(null, A)).toBeNull();
        expect(deriveRivalSubstitution(undefined, A)).toBeNull();
        expect(deriveRivalSubstitution(A, "x")).toBeNull();
    });
    it("alineación igual -> sin entradas ni salidas", () => {
        expect(deriveRivalSubstitution(A, [...A])).toEqual({ ins: [], outs: [] });
    });
});

describe("previousOpponentRotation", () => {
    const st = (order: number, set: number, rot?: string[]) => ({ order, set: { number: set }, ...(rot ? { opponent_rotation: rot } : {}) });
    it("toma el stat anterior más cercano del mismo set con opponent_rotation", () => {
        const cur = st(5, 1, ["9", "2", "3", "4", "5", "6"]);
        const stats = [st(0, 1, ["0", "0", "0", "0", "0", "0"]), st(2, 1, A), st(3, 1), st(4, 2, ["8", "8", "8", "8", "8", "8"]), cur, st(6, 1, ["7", "7", "7", "7", "7", "7"])];
        expect(previousOpponentRotation(stats, cur)).toEqual(A);
    });
    it("null si no hay anterior con rotación", () => {
        const cur = st(1, 1, A);
        expect(previousOpponentRotation([st(0, 1), cur], cur)).toBeNull();
    });
});

describe("formatDorsal", () => {
    it("formato #12", () => {
        expect(formatDorsal("12")).toBe("#12");
        expect(formatDorsal("")).toBe("");
    });
});
