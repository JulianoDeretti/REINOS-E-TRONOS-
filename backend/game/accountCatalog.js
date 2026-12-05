// game/accountCatalog.js — Etapa 103: avatares da conta (emoji, sem imagem enviada pelo usuário: nada de arquivo para validar nem hospedar).
const A = (emoji, name, cat) => ({ emoji, name, cat });
const AVATARS = [
  A('👑', 'Coroa', 'Realeza'), A('🤴', 'Príncipe', 'Realeza'), A('👸', 'Princesa', 'Realeza'), A('🏰', 'Castelo', 'Realeza'), A('🛡️', 'Escudo', 'Realeza'), A('⚜️', 'Flor-de-lis', 'Realeza'),
  A('🦁', 'Leão', 'Animais'), A('🐺', 'Lobo', 'Animais'), A('🦅', 'Águia', 'Animais'), A('🐉', 'Dragão', 'Animais'), A('🐻', 'Urso', 'Animais'), A('🦌', 'Cervo', 'Animais'), A('🐎', 'Cavalo', 'Animais'), A('🦉', 'Coruja', 'Animais'), A('🐍', 'Serpente', 'Animais'), A('🐗', 'Javali', 'Animais'), A('🦊', 'Raposa', 'Animais'), A('🐈‍⬛', 'Gato preto', 'Animais'),
  A('⚔️', 'Espadas', 'Guerra'), A('🏹', 'Arco', 'Guerra'), A('🪓', 'Machado', 'Guerra'), A('🗡️', 'Adaga', 'Guerra'), A('🪖', 'Elmo', 'Guerra'), A('🚩', 'Estandarte', 'Guerra'),
  A('📜', 'Pergaminho', 'Saber'), A('📚', 'Livros', 'Saber'), A('🔮', 'Esfera', 'Saber'), A('🧙', 'Mago', 'Saber'), A('⚗️', 'Alquimia', 'Saber'), A('🔭', 'Luneta', 'Saber'),
  A('⛵', 'Veleiro', 'Mar e terra'), A('⚓', 'Âncora', 'Mar e terra'), A('🌾', 'Trigo', 'Mar e terra'), A('⛰️', 'Montanha', 'Mar e terra'), A('🌲', 'Floresta', 'Mar e terra'), A('🏜️', 'Deserto', 'Mar e terra'),
  A('☀️', 'Sol', 'Céu'), A('🌙', 'Lua', 'Céu'), A('⭐', 'Estrela', 'Céu'), A('🔥', 'Chama', 'Céu'), A('❄️', 'Gelo', 'Céu'), A('⚡', 'Raio', 'Céu'),
  A('🍺', 'Caneca', 'Povo'), A('🎻', 'Alaúde', 'Povo'), A('🕯️', 'Vela', 'Povo'), A('🔔', 'Sino', 'Povo'), A('🎲', 'Dados', 'Povo'), A('💎', 'Gema', 'Povo'),
];
module.exports = { AVATARS };
