// game/employment.js — Etapa 129: UMA régua de desemprego para o jogo todo.
// A população bruta "sem emprego" gira em ~0,80–0,90 por desenho (poucos postos para muitos habitantes);
// a ocupação plena vale quando 20% têm trabalho (Etapa 71). Quem usava a taxa bruta punia o reino para sempre.
const EMPLOYMENT_FULL = 0.20;
const occupiedShare = (rawUnemployment) => Math.min(1, Math.max(0, 1 - rawUnemployment) / EMPLOYMENT_FULL); // 0..1
const perceivedUnemployment = (rawUnemployment) => Math.round((1 - occupiedShare(rawUnemployment)) * 1e9) / 1e9; // 0 = ocupação plena, 1 = ninguém trabalha
module.exports = { EMPLOYMENT_FULL, occupiedShare, perceivedUnemployment };
