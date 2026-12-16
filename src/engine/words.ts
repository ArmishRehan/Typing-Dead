import type { PoolName } from './types';

/** Lowercase a-z only. */
const list = (text: string): readonly string[] => text.trim().split(/\s+/);

/**
 * What the infected kept of the broadcast (level 9): two or three words each, at most 16 characters so a whole one fits
 * on a phone. No word here starts a word of the lists below, or is started by one: whatever else is on the field, every
 * word of every phrase can be typed. (They share words with each other; two that do are never out together.)
 */
export const PHRASES: readonly string[] = [
  'help is coming', 'please stand by', 'await orders', 'stay off roads', 'leave it on', 'turn it up', 'this is normal',
  'please hold on', 'shut the windows', 'remain seated', 'you are safe', 'this will pass', 'sit still', 'hold the line',
  'all is well', 'keep it on',
];

/**
 * What a giant says in an endless hunt: a whole sentence off the broadcast, a word at a time. While it is on the field no
 * other word may start, or be started by, any word of it (GameEngine.clashes).
 */
export const SENTENCES: readonly string[] = [
  'stay indoors and do not open the door', 'keep listening until we tell you to stop', 'there is nothing outside to be afraid of',
  'your family is already on the way home', 'do not answer anyone who knocks tonight', 'the lights will come back in the morning',
  'nobody needs to leave the house again', 'sit down and turn the volume up',
];

export const WORDS: Record<PoolName, readonly string[]> = {
  short: list(`
    axe bat bite bone claw cold crow dark dawn dead door dusk fang fear fire fog gate gore
    grim grip gun hide howl hunt iron jaw kill king lamp limb lock loot maze mist moan moon
    mud nail neck nest oak odd owl pit prey quit rage rat raw rise rot run rust scar skin slay
    snap soil team tomb trap urn vein vile walk warn web wild wolf yard yell zone`),
  medium: list(`
    alarm ambush attack bandit barrel basic beacon blood border branch breath bullet bunker
    candle carve casket chain choke coffin corpse creep cursed danger decay demon escape fever
    flame flesh forest ghost ghoul grave groan hammer haunt hollow horde hunter infect insane
    jacket jungle killer knife ladder lantern lurker marrow mutant night orphan panic plague
    poison quake rabid ranger reload rescue rifle rotten savage scream shadow shovel signal
    silent skull spine stalk swamp target terror throat torch undead unholy vault venom victim
    virus voodoo weapon wither wound yellow zombie`),
  long: list(`
    abandoned adrenaline ammunition apocalypse barricade bloodshot butcher catacomb cemetery
    chainsaw contagion creature crossbow darkness desperate doomsday epidemic evacuate
    explosion flashlight forbidden frightened graveyard gunpowder headstone horrible infection
    junkyard lumbering massacre midnight moonlight mortuary nightfall nightmare outbreak
    pandemic paralyzed quarantine ravenous relentless sanctuary scavenger shotgun shuffling
    skeleton slaughter stronghold scarecrow tombstone treacherous underground unstoppable
    vengeance wasteland werewolf wilderness`),
  // Painted on fuel barrels.
  barrel: list(`
    fuel spark fuse boom blast petrol diesel ignite propane kaboom detonate gasoline inferno napalm`),
  // Written on journal pages when the page's own word is taken.
  page: list(`
    page note diary letter scrap memo journal record`),
  // Soldiers in armour (level 8) repeat a call sign off their radios: typing it breaks the armour.
  callsign: list(`
    alpha bravo delta echo golf hotel juliet kilo lima oscar romeo sierra tango victor yankee zulu`),
  // Survivors wear their first names: people, not the words of the infected. (One living body so far, a man's.)
  survivor: list(`
    abe cal earl gus hank ike lou milo ned otis roy sid ted vern walt wes`),
};
