/** A picture (see scenes.ts) and what is told while it moves. */
export interface Beat { s: string; text: string }
export const NAMES = ['Mango', 'Plum'];
export const PROLOGUE: Beat[] = [
  { s: 'club', text: 'Club Afterglow. Every night the floor is full, and behind the bar glows a lava lamp.' },
  { s: 'wave', text: 'Mango and Plum live in it. One floats up while the other sinks, so they have only ever waved. Lumi, the little bulb below, keeps them warm.' },
  { s: 'closing', text: 'Tonight the club closes for good. The lights go out one by one. Then Frost rolls in: a floodlight, white and ice cold, hired to guard an empty building.' },
  { s: 'theft', text: '"No warm lights after closing time." Frost takes Lumi away. And wax without warmth goes hard, and stays that way.' },
  { s: 'tip', text: 'Plum leans left. Mango leans left. The lamp tips. CRACK! And for the first time, they touch.' },
  { s: 'quest', text: 'Lumi is locked up on the roof, right below the dead neon sign. Go and get Lumi back, before you both go cold!' },
];
export const CHAPTERS: { at: number; title: string; text: Beat[] }[] = [
  { at: 0, title: 'Side one: Last orders', text: [{ s: 'shelf', text: 'The bar is one long shelf, and the way up is a long way round. Stick together.' }] },
  { at: 4, title: 'Side two: The boiler room', text: [{ s: 'cellar', text: 'The laundry chute spits them out in the cellar. It is dark, it smells of oil, and something down here is still humming.' }, { s: 'cellar', text: 'It is the old boiler. "Two of you?" it wheezes. "I remember when they poured that lamp. One ladle, one pour. Get upstairs, and I will give you all the steam I have left."' }] },
  { at: 7, title: 'Side three: The dance floor', text: [{ s: 'dance', text: 'The boiler keeps its word. Up the shaft they fly, and out onto the dance floor, where the speakers have not noticed that the party is over.' }, { s: 'dance', text: 'One ladle, one pour. Plum cannot stop thinking about it. "Were we one blob, once?" Mango has no answer. Frost has: "Two is inefficient."' }] },
  { at: 11, title: 'Side four: The roof', text: [{ s: 'opening', text: 'The mirrorball saw everything, every night, for years. "One blob, yes," it says. "Then the lamp was switched on, and you came apart to dance."' }, { s: 'roof', text: 'Above them is open sky, wind, and a sign that reads AFTERGLOW in dead glass letters. Lumi is up there. And so is Frost.' }] },
];
export const ENDING: Beat[] = [
  { s: 'thaw', text: 'Frost sputters, blinks, and goes a soft, embarrassed yellow. The cage falls open. "Oh," says Frost. "So that is warm."' },
  { s: 'letters', text: 'Lumi looks up at the sign. It needs two colours: rose gold for the first half, violet for the second. One big blob would only ever light half a word.' },
  { s: 'shine', text: 'So they stop asking whether they are one or two. Mango pours into AFTER. Plum pours into GLOW. The coil hums, and the whole street turns to look.' },
  { s: 'party', text: 'People come out onto their balconies. Somebody still has a key. Somebody else has a record. By midnight the club is full.' },
  { s: 'home', text: 'There is a new lamp behind the bar now, with Lumi below and a second bulb on top, so anybody can rise or sink whenever they like. Most nights, they meet in the middle.' },
];
/** Pictures for the wall. rec = records needed. */
export const PICTURES = [
  { s: 'pour', name: 'One ladle, one pour', rec: 2 }, { s: 'opening', name: 'Opening night', rec: 6 }, { s: 'birthday', name: 'Fifty years of steam', rec: 12 }, { s: 'choir', name: 'The moth choir', rec: 16 },
  { s: 'babyfrost', name: 'Little Frost learns the alphabet', rec: 22 }, { s: 'swim', name: 'A day at the oil', rec: 26 }, { s: 'band', name: 'The Cold Fronts, live', rec: 32 }, { s: 'family', name: 'Everybody say wax', rec: 38 },
];
