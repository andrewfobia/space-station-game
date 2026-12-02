// Общие константы игры. Единицы сцены: 540x960 (портретный фон растянут на всю высоту экрана).
export const SCENE_W = 540;
export const SCENE_H = 960;
export const CHAR_H = 190;           // высота персонажа на переднем плане (единиц сцены), дальше — меньше (глубина)
export const WALK_SPEED = 150;       // единиц/с по горизонтали на переднем плане (по y и вдаль — медленнее)
export const FOOT_MARGIN = 6;        // отступ ног от края пола
export const INTERACT_RADIUS = 95;   // дистанция до терминала для «Использовать»
export const SAVE_KEY = 'spacestation.save.v1';
export const CHAT_MAX_LEN = 80;
export const START_CREDITS = 100;
export const NET_SEND_INTERVAL = 0.1; // секунд между отправками позиции
export const FADE_TIME = 0.25;        // затемнение при смене сцены (в каждую сторону), сек
export const EMOTE_TIME = 3;          // сколько длится эмоция/жест, сек
