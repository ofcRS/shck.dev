/*
 * dossier.js: every word the unit clerk writes: who the man was, what the
 * hunt cost, one line of intelligence, and what gets shouted across a field.
 * Pure data and seeded choice; no DOM, no Math.random().
 *
 * INTERFACE (docs/superpowers/specs/2026-12-24-hunt-design.md)
 *
 *   makeFile(seed, id, page) -> {
 *     name, age, region, before, reason, service,
 *     pocket: [text],      two things; the first is what the photograph shows
 *     pocketImage,         that photograph, 'phone' or 'gnome': PHOTO_NAMES
 *     message, paid,       paid is what came after: only for the dead
 *     // beyond the contract:
 *     family,              'Wife. Daughter, 6.'
 *     messageTo,           whose message and in what state, a short label
 *     paidImage,           a photograph of what the family got, one of
 *                          PAID_PHOTOS, or null: then there are only words
 *     prisoner,            what the clerk writes instead of paid if he lives
 *     portrait,            'mid-3': PORTRAITS, by his age, or for a man from
 *                          prison. Never the same for two of one hunt
 *     about,               'before' | 'reason' | 'service': the one of the
 *                          three that goes on the first sheet
 *     keys,                the English of every line, under the same names (and
 *                          pocket a list): what the memory is told
 *   }
 *   closing(result, seed, page) -> { ledger: [[label, value]], line, key }
 *                          result is the mission's; result.vehicle (a key of
 *                          VEHICLE_TYPES or null) names what was struck off.
 *                          line is about what happened if anything did
 *                          (remarks.js), and '' if there is nothing left to
 *                          say; key is the English of it
 *   intelLine(kind, count, seed, vehicle, page) -> string, English
 *                          vehicle: which one, for a line true of it alone
 *   shout(situation, seed, n, company) -> { ru, en }, what he shouts and
 *                          what it means in English
 *                          situation: a person event type; n counts up, and
 *                          the same words do not come twice in a row. company
 *                          is how many men are about: one man alone does not
 *                          talk to the other
 *   lostNote(fate, seed, id, page) -> string     for a man who got away, 'wounded'
 *                          or 'escaped': the clerk has no file on him
 *   nextLine(strike, people, seed, page) -> string   between two birds; '' when
 *                          there is nothing to be funny about, or nothing new
 *   HANDS_UP               the one line for a man killed after surrendering;
 *                          English, whoever shows it says it
 * page, always last and always optional, is what the player has read already
 * (deck.page() of deck.js). With it the line shown longest ago comes first, and
 * page.turn, how many reports of this sortie he has had, makes another man of
 * him: whoever flies it again finds somebody else there. Without it the seed
 * alone decides.
 *
 * and for the ladder (docs/superpowers/specs/2026-12-25-gentle-start-design.md)
 *
 *   levelWords(id) -> { title, order, adds }   for a sortie of
 *                          src/mission/ladder.js or specials.js; id 'open' or anything
 *                          unknown is the open hunt. adds is the one thing
 *                          that is new, a few words
 *   washerFile(seed, again) -> the washing machine's file, the same shape as
 *                          a man's where it can be. Its sortie always has the
 *                          same seed, so the first sheet is the one below;
 *                          again, how often it has been read, turns the page.
 *                          closing() knows a hunt for it by
 *                          result.kind === 'washer'
 *   operatorLine(situation, seed, n, thing) -> English, eight words at most,
 *                          from the second operator. thing: true when it is
 *                          the washing machine and not a man. The situations
 *                          are the keys of OPERATOR; '' for any other
 *   heatLine(before, after, seed, page) -> string    after an open hunt: the
 *                          figure, and a line if there is one he has not just read
 *   heatKey(before, after, seed, page) -> the English of that line, or ''
 *
 * THREE LANGUAGES. Every line is chosen in English, so a seed is the same
 * hunt in all of them, and then said (src/i18n/index.js) in the player's. A
 * file and an account are written at once, in the language of the moment:
 * whoever shows them for longer asks again, with the same seed and page. A file keeps
 * `place` and `married` in English for closing(). Three things are handed on
 * by somebody who holds them (the mission, the guide, the men) and so come in
 * English for the screen to say: intelLine, operatorLine and shout. The
 * objects of levelWords are always in the language of the moment.
 *
 * NO CONTRADICTIONS. A person is drawn first (age, family, prison) and every
 * line says what it needs of him, in a short condition string:
 *   '35-58'        his age
 *   'wife' 'ex' 'single'                   exactly one is true
 *   'nowife' 'mum' 'nomum' 'dad' 'nokid'   'kid' = any child
 *   'boy' 'girl' 'small' 'teen' 'grown' 'grand'
 *   'con' 'free'   came out of a penal colony, or did not
 *   '+x'           taking this line makes x true for the rest of the file
 *   '?x'           needs x: the message about tiles needs the bathroom
 *   '=x'           needs x just the same, but is not an answer to it
 *   '-x'           impossible with x
 * Lines that need something said earlier are preferred when they fit, so a
 * file reads as one man and not as five slips of paper. The two men of one
 * hunt are written together and never share a line.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { createRng } from '../util/rng.js';
import { say, count as counted, term, number } from '../i18n/index.js';
import { pickFrom } from './deck.js';
import { huntRemark } from './remarks.js';
import { SPECIALS, specialById } from './specials.js';

/* ---- Names and places. First name and patronymic initial, no more. ---- */

const NAMES_YOUNG = ['Nikita', 'Danila', 'Kirill', 'Artyom', 'Maksim', 'Ilya', 'Egor', 'Roman', 'Gleb', 'Stanislav', 'Matvei', 'Timofei', 'Vadim', 'Semyon'];
const NAMES_MIDDLE = ['Andrei', 'Dmitri', 'Aleksei', 'Sergei', 'Pavel', 'Oleg', 'Anton', 'Vitaly', 'Evgeny', 'Konstantin', 'Igor', 'Maksim', 'Roman', 'Stepan', 'Mikhail', 'Eduard'];
const NAMES_OLD = ['Viktor', 'Yuri', 'Nikolai', 'Valery', 'Gennady', 'Anatoly', 'Boris', 'Leonid', 'Vasily', 'Fyodor', 'Aleksandr', 'Pyotr', 'Arkady', 'Grigory'];
const INITIALS = ['A', 'B', 'V', 'G', 'D', 'E', 'I', 'K', 'L', 'M', 'N', 'O', 'P', 'R', 'S', 'F', 'Yu'];
const REGIONS = [
  'Samara', 'Penza', 'Kirov', 'Tver', 'Omsk', 'Perm', 'Kurgan', 'Vologda', 'Saratov', 'Chelyabinsk', 'Pskov', 'Ivanovo',
  'Ulyanovsk', 'Tula', 'Rostov', 'Novosibirsk', 'Tomsk', 'Orenburg', 'Kemerovo', 'Arkhangelsk', 'Tambov',
  'Smolensk', 'Kostroma', 'Astrakhan', 'Volgograd', 'Krasnoyarsk', 'Irkutsk', 'Amur', 'Moscow', 'Leningrad', 'Kaluga',
  'Lipetsk', 'Oryol', 'Ryazan', 'Yaroslavl', 'Sverdlovsk', 'Tyumen',
];

/* ---- What he did before. ---- */

const BEFORE = [
  ['Installed suspended ceilings. Most are still suspended.', 'free 23-58 +shop'],
  ['Regional sales, plastic windows.', 'free 24-55'],
  ['Night guard at a car park with no cars in it.', 'free 38-58'],
  ['Studied logistics for three terms. Expelled for not arriving.', 'free 19-24 +self'],
  ['Gravel lorry, the quarry road, both directions.', 'free 24-58 +drives'],
  ['Loader at a brewery. Parted on good terms with the product.', 'free 21-55'],
  ['Taught physical education.', 'free 26-58 +whistle'],
  ['Nothing you could put on a form. It is on the form.', 'free 22-58 +self'],
  ['Warehouse, nights. Promoted once, by mistake.', 'free 22-50'],
  ['Sold phone cases in an underpass.', 'free 19-35 +self'],
  ['Shawarma kiosk, until the inspection.', 'free 24-50 +kiosk +self'],
  ['Beekeeper. Forty hives, now six.', 'free 38-58 +bees +self'],
  ['Boiler man at a primary school. The school has been cold since.', 'free 35-58'],
  ['Repaired lifts. Took the stairs.', 'free 24-58 +shop'],
  ['Courier. First the yellow bag, then the green one.', 'free 19-34 +drives +self'],
  ['Deputy manager of a tyre shop.', 'free 26-50'],
  ['Unemployed, with references.', 'free 24-58 +self'],
  ['Bass guitar in a wedding band.', 'free 25-56 +self'],
  ['Sawmill, twelve years. Nine fingers.', 'free 32-58 +shop'],
  ['Traffic police, up to the audit.', 'free 28-50 -trafficstop'],
  ['Fitted kitchens. Two are unfinished and both clients have been in touch.', 'free 24-56 +self'],
  ['Called himself an investor.', 'free 25-45 +crypto +self'],
  ['Barber. Fourteen reviews, one of them his own.', 'free 20-42'],
  ['Changed oil in his father\'s garage.', 'free 19-27 dad +self'],
  ['Supermarket security. In four years he caught one man, with cheese.', 'free 25-58'],
  ['Tractor driver, seasonal. This is the other season.', 'free 26-58 +drives'],
  ['Coal, fifteen years, underground.', 'free 35-58'],
  ['Betting on football, which he entered as "analysis".', 'free 21-45 +bets +self'],
  ['Built stoves. Booked solid until June.', 'free 30-58 +self'],
  ['Hospital orderly.', 'free 20-55'],
  ['Karaoke host at a hotel on the ring road.', 'free 25-50'],
  ['Carried nineteen-litre water bottles up to offices. Never saw anyone drink it.', 'free 21-45'],
  ['Rented out bouncy castles.', 'free 27-50 +self'],
  ['Trolleybus driver, route 4. There is no longer a route 4.', 'free 30-58 +drives'],
  ['Assistant to an assistant at the district administration.', 'free 22-40'],
  ['Welder. Go and look at the footbridge in his town. Do not walk on it.', 'free 25-58 +shop'],
  ['Chess coach at a house of culture.', 'free 30-58 +chess'],
  ['Fish counter.', 'free 20-55'],
  ['Driving instructor. Fourteen complaints, twelve about the singing.', 'free 30-56 +drives'],
  ['Kept pigs, then a loan, then no pigs.', 'free 35-58 +loan +bank +self'],
  ['Flipped flats. One flat.', 'free 28-50 +self'],
  ['Guide at the museum of a factory that has closed.', 'free 25-58'],
  ['School, then one summer at a car wash.', 'free 19-20 +self'],
  ['First year of veterinary college. Good with cows.', 'free 19-22 +self'],
  ['Refereed third-division football. Parked two streets away.', 'free 28-50 +whistle +self'],
  ['Sewage works, deputy shift lead. Forty-one signatures on the leaving card.', 'free 30-58'],
  ['Wrote the horoscopes for a free newspaper. Ours says he was a Virgo.', 'free 26-58'],
  ['Sold garden sheds out of a garden shed.', 'free 28-58 +self'],
  ['Postman, until the post office became a pharmacy.', 'free 24-58'],
  ['Piano removals. Will tell you about the ninth floor.', 'free 24-52'],
  ['Electrician.', 'free 22-58 +shop'],
  ['Three years on a turkey farm. Does not eat turkey.', 'free 21-50'],
  ['Played a bear at children\'s parties. Owned the bear.', 'free 23-50 +bear +self'],
  ['Cement plant, bagging line, then a rumour about the cement plant.', 'free 25-58 +shop'],

  ['Penal colony, year four of nine. A neighbour, a drill, a Sunday.', 'con 26-58'],
  ['Penal colony, year two of six. Four kilometres of copper cable.', 'con 23-55'],
  ['Penal colony, seventh year. Maintains it was self-defence. The other man was asleep.', 'con 29-58'],
  ['Fraud, four years. Sold one car to nine people.', 'con 25-55'],
  ['Burglary. Arrested when he went back for his hat.', 'con 22-50'],
  ['Colony librarian. Before that, two armed robberies of the same pharmacy.', 'con 25-55 +library'],
  ['On remand over a tractor.', 'con 20-45 +remand'],
  ['Manslaughter, five years in. Sews work gloves. We have a pair; good gloves.', 'con 27-58'],
  ['Bribery. He was the one receiving.', 'con 32-58'],
  ['Stole a cash machine. Could not open it. Was found living with it.', 'con 22-48'],
  ['Colony kitchen, third year of eight. Nobody has asked him about the stew.', 'con 25-58'],
];

/* ---- Why he signed. ---- */

const REASON = [
  ['Bathroom renovation. The builder wanted half in advance.', 'free 26-58 +bath'],
  ['Car loan at 22 percent. The car has gone. The loan is in good health.', 'free 23-55 +loan +bank'],
  ['A dare, made at a funeral.', 'free 19-42 +dare'],
  ['His wife\'s lawyer.', 'free wife 26-55 +lawyer'],
  ['Read the signing bonus as a monthly figure.', 'free'],
  ['Thought the office was hiring for the railway.', 'free'],
  ['Three small loans, the third to pay the second.', 'free 21-55 +loan +bank'],
  ['Child support, seven months behind.', 'free ex kid -grown +alimony'],
  ['Television.', 'free 35-58'],
  ['A friend was in the queue ahead of him. The friend changed his mind.', 'free 19-45'],
  ['To get out of a wedding. His.', 'free single 22-38 +fled'],
  ['The recruiter said driver, rear area, hot meals.', 'free 21-58 +driver'],
  ['His mother-in-law moved in.', 'free wife 28-55 +mil'],
  ['Was promised a post guarding a bridge. The bridge exists, we checked.', 'free 25-58'],
  ['Drunk, and the office was open.', 'free 21-58'],
  ['The plant stopped paying in March. The billboard is opposite the gate.', 'free 24-58 =shop +plant'],
  ['Two implants and a bridge.', 'free 32-58 +teeth'],
  ['Conscript. Signed the contract in exchange for a phone call home.', 'free 19-21 mum'],
  ['Lost 340,000 roubles on a match he had information about.', 'free 21-50 +bets'],
  ['"Bored." His handwriting, in the box provided.', 'free 19-32'],
  ['Mortgage, twenty-three years remaining.', 'free 28-46 +mortgage'],
  ['His brother signed first and sent home a photograph of the food.', 'free 20-50 +brother'],
  ['Stopped for a broken tail light. They offered him the fine, the cell or the form.', 'free 20-50 +trafficstop'],
  ['The foreman went round the workshop with a list and a pen on a string.', 'free 22-58 =shop'],
  ['His daughter needed a better phone than the neighbour\'s daughter.', 'free girl teen +phonegift'],
  ['A fishing boat. Second-hand, two owners, seen twice.', 'free 35-58 +boat'],
  ['Did not open the door for eight weeks. Opened it for a pizza.', 'free 22-45'],
  ['Owed a man known as Uncle Vitya, who is not an uncle.', 'free 21-52 +vitya'],
  ['The district was two men short of its number, and he was at the bus stop.', 'free'],
  ['Ticked "patriotism". Also ticked "debt", "housing" and "other".', 'free'],
  ['His wife said he would never go through with it.', 'free wife 24-55 +oldwife'],
  ['A coin with a dog on it.', 'free 21-45 +crypto'],
  ['Dental school for his son. Five years, fee-paying.', 'free boy grown 42-58 +tuition'],
  ['Court order: a fence, forty centimetres into the neighbour\'s side.', 'free 32-58 +fence'],
  ['To stop being asked what he planned to do with himself.', 'free 19-27'],
  ['His father\'s funeral, which the firm had done on credit.', 'free 28-55 +orphan'],
  ['A snowmobile.', 'free 25-52 +snow'],
  ['Went along to keep his cousin company. The cousin failed the medical.', 'free 20-50 +cousin'],
  ['Wanted to leave town. The bus is on Thursdays; the recruiter is there daily.', 'free 19-36'],
  ['One restaurant bill.', 'free 24-48'],
  ['Believed in it. Rare. We passed the form round the office.', 'free 19-58'],
  ['Sixty-one parking tickets.', 'free 24-52 +parking'],
  ['The doctor told him he was fit. Nobody had said that in years.', 'free 45-58'],
  ['The wedding. A hundred and forty guests and a horse.', 'free wife nokid 22-34 +wedding'],
  ['The roof. It was going to be green.', 'free 35-58 +roof'],
  ['Signed by torchlight during a power cut. Understood it was about the meter.', 'free 45-58'],
  ['Refused twice. The third form had no box for it.', 'free 20-55'],
  ['Veterans ride the bus at half price.', 'free 50-58'],
  ['Lost his licence and his job was driving. After that it was a short conversation.', 'free 23-56 =drives'],
  ['Asked for a loan at the bank. The next desk was the recruiter\'s.', 'free 22-56 +bank'],
  ['A chainsaw, a trailer for the chainsaw, a car to pull the trailer.', 'free 28-58 +loan +bank'],

  ['A pardon after six months, as he understood it.', 'con -remand +pardon'],
  ['A pardon. The colony got a new minibus.', 'con -remand +pardon'],
  ['There was one bed by the window and he was never going to get it.', 'con +window'],
  ['Eight hundred steps a day round the yard. Wanted a walk.', 'con'],
  ['Asked in the gym, by a man in a good coat.', 'con'],
  ['Pardon, clean record, driving licence returned. Mostly asked about the licence.', 'con 24-58 -remand +pardon'],
  ['All of barrack four signed. He was asleep, and signed after lunch.', 'con -remand +barrack'],
  ['Parole refused twice, in the same handwriting.', 'con 25-58 -remand +pardon'],
  ['Owed the barrack 160 packets of cigarettes.', 'con -remand +barrack'],
  ['More years left on the sentence than months on the contract.', 'con 27-58 -remand +pardon'],
];

/* ---- How it went. ---- */

const SERVICE = [
  ['Eleven days, two of them training.', ''],
  ['Rifleman, five weeks. Boots issued in the fourth.', ''],
  ['Third contract. The second ended without anyone telling him.', 'free 23-58'],
  ['Listed as a cook. No kitchen has been found.', ''],
  ['Nine months, six of them in hospital with the same ankle.', 'free'],
  ['Assault platoon, seventeen days. Above average.', ''],
  ['Signals. He carried the cable.', ''],
  ['Seven weeks. Reported dead in the second by his sergeant, who drew his pay.', ''],
  ['Stretcher bearer. It takes two.', ''],
  ['One year. Leave approved, from Friday.', 'free 20-58 +leave'],
  ['Engineers. Issued with a shovel, and later with a better shovel.', ''],
  ['Thirteen days. The paperwork for the first twelve is still in the post.', ''],
  ['Machine gunner. There has been no machine gun since October.', ''],
  ['Two months. Slept through the orientation film.', ''],
  ['Rifleman. Under "rank" he wrote "temporary".', ''],
  ['Six months. The roll shows him present today, tomorrow and on Sunday.', ''],
  ['Replacement for a replacement.', ''],
  ['Eight days. The jacket still has the folds in it.', ''],
  ['Ten months, no leave, one medal. The medal has another man\'s name on it.', 'free'],
  ['Reconnaissance, according to him.', ''],
  ['Three weeks. Carried water to a position that had moved.', ''],
  ['Fourteen months. The longest-serving man in his platoon, by thirteen.', 'free 21-58'],
  ['Unit clerk, until he corrected the major\'s spelling.', 'free'],
  ['Kitchen, then words with the major about onions, then here.', 'free +onions'],
  ['Five days. Had not unpacked.', ''],
  ['Rifleman, four months. Rifle, two.', ''],
  ['Sent forward to find the last man who was sent forward.', ''],
  ['Quartermaster\'s store. There was a stocktake.', 'free 25-58'],
  ['Seven months. Knows a shortcut.', ''],
  ['Drove the colonel\'s car for a week. Then the colonel\'s wife drove it.', 'free'],
  ['Rifleman. Two weeks on the line, one of them asleep.', ''],
  ['Sapper. Has found four mines, three of them on purpose.', ''],
  ['Nine months in. Has asked in writing when it ends. The reply was a calendar.', 'free'],
  ['Drone unit, for a morning.', ''],
  ['Assault group. The group is now a pair.', ''],
  ['Ammunition carrier, up. Casualty carrier, down.', ''],
  ['Three months. Commended for initiative, then told to stop.', ''],
  ['Rifleman, sixteen days. Appears in the group photograph as an elbow.', ''],
  ['Dug for a month. Knows the soil here better than the owner.', ''],
  ['Guarded a fuel dump. There is no fuel dump now, through no fault of his.', ''],
  ['Mortar crew, then the mortar was needed elsewhere.', ''],
  ['Rifleman. Nine days. Known to the others as "the new one", then as "the old one".', ''],
  ['Radio operator. Wrong frequency since Tuesday.', ''],
  ['Sent to the front for losing a stapler.', 'free'],
  ['Six weeks, no complaints. We have looked.', ''],
  ['Volunteered to go back for the kettle.', ''],
  ['Penal assault unit. Five months and twenty-six days, of six months.', 'con ?pardon'],
  ['Penal assault unit, second week. The first week had a different roster.', 'con'],
  ['Penal assault unit. Section leader since the morning.', 'con'],
];

/* ---- His pockets. For each photograph what is written under it: the picture
 * shows the thing, the words are only for what cannot be seen. ---- */

const PHOTO = {
  phone: [
    ['Phone. Cracked, 4 percent, still receiving.', ''], ['Phone. Fourteen missed calls, all from one bank.', '?loan'],
    ['Phone. The alarm goes at six. We cannot turn it off.', ''], ['Phone. Two hundred photographs of a car engine.', ''],
    ['Phone. Location services: on.', ''], ['Phone. A step counter, very proud of him today.', ''],
    ['Phone. Open at a recipe for pilaf.', ''], ['Phone. No signal here. He had walked out to look for one.', ''],
  ],
  drawing: [
    ['Drawing, crayon. He is the tall one.', ''], ['Drawing, folded eight times. On the back, a sum in his writing.', ''],
    ['Drawing. The clerk\'s daughter does the sun the same way.', ''],
  ],
  icon: [
    ['Icon, from his mother. Laminated, against the damp.', 'mum'], ['Icon. Price sticker on the back.', ''],
    ['Icon. Issued one per man, signed for.', ''], ['Icon. He is on record as not believing in it.', ''],
  ],
  keys: [
    ['Flat keys, two. Car key, one. The car was sold in May.', ''], ['Keys to a flat with new locks.', 'ex'],
    ['Keys. The fob still unlocks something, somewhere, a long way off.', ''], ['Keys. A label on them says "not these".', ''],
  ],
  tag: [
    ['Identity tag, blank. The engraver is on leave.', ''], ['Identity tag with nothing on it. He bought it himself.', ''],
    ['Identity tag. A previous number has been filed off.', ''],
  ],
  tin: [['Tin. The knife gave up first.', '']],
  spoon: [['Spoon, property of Canteen No. 3.', '+spoon']],
  toothbrush: [['Toothbrush, sawn in half to save weight. Also a two-kilo padlock.', '']],
  tap: [['Bathroom tap. Not from his bathroom.', '']],
  remote: [['Television remote. The television would not fit.', '']],
  hairdryer: [['Hairdryer. The nearest socket is nine kilometres back.', '']],
  propeller: [['Drone propeller, worn for luck.', '']],
  drum: [['Door of a washing machine. The rest got away.', '']],
  sock: [['Sock, one. The other is on leave.', '']],
  lure: [['Fishing lure. Nothing here bites.', '']],
  chess: [['Chess set, made of bread. He was often a pawn short.', '']],
  duck: [['Rubber duck. Will not give its rank.', ''], ['Rubber duck. No bath since August.', '']],
  scratch: [['Lottery card. He was waiting for a lucky day.', '']],
  gnome: [['Garden gnome. Reported missing before he was.', '']],
  socket: [['Wall socket, with the wall. He was in a hurry.', '']],
  medal: [['Medal, in its wrapper. May be returned within fourteen days.', '']],
  boots: [['Boots, one pair, as issued.', '']],
  icecream: [['Waffle iron. He told the platoon it was a mine.', '']],
};
export const PHOTO_NAMES = Object.freeze(Object.keys(PHOTO));
/* What anybody at all may have on him; a drawing needs a daughter. */
const ANYBODYS = PHOTO_NAMES.filter((name) => name !== 'drawing');

/* Anything else he had on him. */
const POCKET = [
  ['Petrol receipt, 40 litres.', 'free'],
  ['Bus pass, valid to the end of January.', 'free'],
  ['Sunflower seeds, both pockets.', ''],
  ['Lottery ticket. We scratched it. Nothing.', ''],
  ['Tin opener. No tin.', ''],
  ['Bank card. The bonus has not arrived.', ''],
  ['Cigarette, borrowed. The lender has written his name on it.', ''],
  ['Cigarettes. The packet warns him about his heart.', '35-58'],
  ['Leave application. Needs one more signature.', '-leave'],
  ['Insurance form, blank from "beneficiary" down.', ''],
  ['Complaint about the food, in triplicate.', ''],
  ['Reading glasses, one arm taped.', '45-58'],
  ['Photograph of a car.', ''],
  ['Passport photographs, three. Eyes closed in all of them.', ''],
  ['Nasal spray, finished.', ''],
  ['Crime novel. Bookmark at page 212 of 214.', ''],
  ['SIM cards, five.', ''],
  ['Coffee card. Nine stamps of ten.', 'free'],
  ['Condom, expired.', '22-50'],
  ['Shopping list in a woman\'s handwriting. Everything ticked but the eggs.', 'wife'],
  ['Thermal blanket, in its wrapper.', ''],
  ['Leaflet: "If you hear a drone". Never unfolded.', ''],
  ['Earplugs.', ''],
  ['Business cards, a full box. Previous employer.', 'free 26-55 -self'],
  ['Wedding ring, in the small pocket.', 'wife'],
  ['Wedding ring, on a bootlace.', 'ex'],
  ['A milk tooth in a matchbox.', 'small'],
  ['Hair clip, pink.', 'girl small'],
  ['Toy lorry, three wheels.', 'boy small'],
  ['School report. Mostly threes. He had signed it.', 'teen'],
  ['Ultrasound picture, October.', 'free wife nokid 22-40 -wedding -lawyer +baby'],
  ['Letter from class 4B to "Dear soldier". Forty identical words, one good dog.', ''],
  ['Photographs, six. The same cat.', '+cat'],
  ['Hotel sewing kit.', ''],
  ['Cognac, miniature. On the label, in pen: "after".', ''],
  ['Painkillers, two. The packet holds twenty.', ''],
  ['Harmonica. The platoon had written in about it.', '40-58'],
  ['Fishing licence, valid.', 'free 30-58'],
  ['Hooks and line in a mint tin.', '28-58'],
  ['Voucher for a perfume shop, 1,000 roubles.', ''],
  ['A woman\'s watch, engraved "To Galina". No Galina on file.', ''],
  ['Earrings, new, price tag on.', ''],
  ['Dog treats.', ''],
  ['Map of the sector, drawn from memory by someone with a poor one.', ''],
  ['The PIN, on a slip of paper marked "PIN".', ''],
  ['Pay slip, with questions in the margin.', ''],
  ['Contract, page 4 of 9.', ''],
  ['Crossword. Stuck on 14 across.', ''],
  ['Pebble.', ''],
  ['Fridge magnet from the seaside.', ''],
  ['Unpaid gas bill, used as an envelope. Inside it, a gas bill.', ''],
  ['Hand warmer, still warm.', ''],
  ['Court summons, for the 14th.', 'free'],
  ['Release certificate, laminated.', 'con -remand'],
  ['Playing cards, one pack. Five queens.', 'con'],
  ['A list of who owes him tea.', 'con'],
  ['Appointment card: tattoo, second session.', 'free 19-36'],
  ['Student card. Still gets him into the cinema.', 'free 19-24'],
  ['Blood pressure tablets, in days. Taken up to Thursday.', '48-58'],
  ['Photograph of four men from the platoon. Three have been crossed out, neatly.', ''],
  ['A prayer, printed off the internet with the advert.', ''],
  ['Radio battery, flat. Spare radio battery, flat.', ''],
  ['Penknife engraved "Best Dad".', 'kid'],
  ['Penknife engraved "To Grandad".', 'grand'],
  ['Spanner, 13 mm. The one that is always missing.', ''],
  ['350 roubles and a token for a supermarket trolley.', 'free'],
  ['Tea bags, used, dried, four.', ''],
  ['Comb, three teeth.', ''],
  ['A referral to a sleep clinic.', '30-58'],
  ['Socks, new, one and a half pairs.', ''],
  ['Receipt for a pair of night-vision goggles. No goggles.', ''],
  ['Letter to himself, "open in five years". We opened it. It asks about the car.', '19-40'],
  ['Onion.', ''],
  ['A doorbell.', ''],
  ['Loan schedule, thirty-six rows. Four ticked.', '?loan'],
  ['Tile sample, grey.', '?bath'],
  ['Betting slip, five matches. Four came in.', '?bets'],
  ['Photograph of a boat belonging to someone else.', '?boat'],
  ['Letter from her lawyer. He has drawn a horse on it.', '?lawyer'],
  ['Plan of a fence, 1:50.', '?fence'],
  ['Bee veil.', '?bees'],
  ['Kiosk keys. The kiosk is a flower bed now.', '?kiosk'],
  ['Roofing catalogue, corner turned down at the greens.', '?roof'],
  ['Dental X-ray, folded in four.', '?teeth'],
  ['Whistle.', '?whistle'],
  ['Library book, two years overdue, property of the prison service.', '?library'],
  ['Parking ticket. Dated after he enlisted.', '?parking'],
  ['Brochure, snowmobiles. He had circled the cheap one.', '?snow'],
  ['A bear\'s paw, left, polyester.', '?bear'],
  ['Wedding invitation. His own.', '?fled'],
];

/* ---- The last thing on his phone: [whose and what, text, condition]. ---- */

const MESSAGE = [
  ['To his mother, sent', 'Everything is fine. Quiet. Boring, even.', 'mum'],
  ['To his mother, sent', 'Socks arrived. One of them is Dad\'s.', 'mum dad'],
  ['To his mother, not sent', 'Don\'t come to the station. I\'ll ring first.', 'mum'],
  ['From his mother, unread', 'Are you wearing the hat', 'mum'],
  ['From his mother, read', 'Your cousin has a job at the airport now.', 'mum 19-45 -cousin'],
  ['To his wife, not sent', 'Who is Denis', 'wife -wedding'],
  ['To his wife, not sent', 'What do you mean sold it', 'wife'],
  ['To his wife, sent', 'The boiler password is your birthday. Sorry. My birthday.', 'wife -lawyer'],
  ['From his wife, unread', 'The washing machine is doing it again', 'wife -lawyer'],
  ['From his wife, unread', 'ring when you can. nothing urgent. the car is fine', 'wife -lawyer'],
  ['To his ex-wife, not sent', 'You can keep the sofa.', 'ex'],
  ['From his ex-wife, read', '?', 'ex'],
  ['To the bank, sent', 'I am at work and cannot talk.', ''],
  ['From the bank, unread', 'Congratulations! You are preapproved.', '?bank'],
  ['To the bank, sent', 'What happens if the borrower moves', '?loan'],
  ['From the bank, unread', 'We notice you have not opened our last six messages.', '?loan'],
  ['Voice message, 41 seconds', 'Wind, mostly. Then: "Hang on, something\'s buzzing."', ''],
  ['Voice message, 3 seconds', 'Breathing, then an apology to a wrong number.', ''],
  ['To his landlord, not sent', 'Rent will be late this month', 'free nowife 20-45 -mortgage'],
  ['To his brother, sent', 'If the money comes don\'t tell Mum how much', 'mum'],
  ['To his brother, sent', 'They showed us on the news. That\'s not us, we don\'t have a tank', ''],
  ['To a neighbour, sent', 'He gets ONE spoon. He will tell you two. He is lying.', '?cat'],
  ['To someone at work, sent', 'Is my locker still mine', 'free -self'],
  ['Draft, no recipient', 'I have been thinking', ''],
  ['Draft, six weeks old', 'Happy birthday', ''],
  ['To the recruiter, sent', 'Hello, you said driver', '?driver'],
  ['To the recruiter, sent', 'Hello, is there a cooling-off period', 'free'],
  ['To a group of 14, sent', 'who took my spoon', '-spoon'],
  ['To his sergeant, no reply', 'Which tree', ''],
  ['To his sergeant, no reply', 'Is the buzzing ours', ''],
  ['To a contact saved as DO NOT ANSWER', 'All right.', ''],
  ['To a dental clinic, sent', 'Can I move Tuesday to any other Tuesday', 'free 25-58'],
  ['On a dating site, sent', 'Can\'t send a photo, it\'s classified. I\'m tall', 'nowife 21-48 -fled'],
  ['To a girl from school, not sent', 'I\'m sort of a pilot', 'single 19-28 -fled'],
  ['To a shop, sent', 'It says delivered. To who', ''],
  ['Reminder, set for April', 'Winter tyres off.', 'free 22-58'],
  ['Last search', 'does foil work against thermal camera', ''],
  ['Last search', 'how far away can you hear a drone', ''],
  ['Last search', 'can you return a signed contract', ''],
  ['Last search', 'cancel gym membership from another region', '20-45 free'],
  ['Last search', 'is a trench a building', ''],
  ['Last search', 'pension calculator', '46-58'],
  ['Last search', 'baby names not popular', '?baby'],
  ['Last search', 'how deep is snow warm', ''],
  ['Note, pencil', 'Bulbs. Boiler filter. Ring Mum.', 'mum 25-58 free'],
  ['Note, pencil', 'Owed: Kostya 500, Lyokha 200. Owing: see other side.', ''],
  ['Automatic, unread', 'Dear subscriber, you are now roaming.', ''],
  ['Automatic, unread', 'Rate your recent visit to the recruitment office.', 'free'],
  ['To his son, sent', 'It wasn\'t a tank, more of a lorry. I\'ll ask if I can sit in it', 'boy small'],
  ['To his son, sent', 'Daddy is in a long meeting', 'boy small'],
  ['To his daughter, sent', 'Next time do the dog as well', '?drawing'],
  ['To his daughter, sent', 'Who is he and what does his father do', 'girl teen'],
  ['To his daughter, sent', 'Which colour', '?phonegift'],
  ['To his son, sent', 'Do not fail anatomy. It costs extra', '?tuition'],
  ['To his son, no reply', 'Do you need the drill or can I tell Pasha he can have it', 'boy grown'],
  ['To his son, sent', 'Sell the garage before the spring. In spring they haggle', 'boy grown free'],
  ['To his granddaughter, sent', 'Grandad\'s phone is at 4 percent so quickly: no', 'grand'],
  ['To someone called Lyosha, sent', 'Say hello to Lena in accounts. Don\'t say where from', 'free 24-58 -self'],
  ['To his father, not sent', 'You were right about the car', 'dad 20-45'],
  ['To the tiler, sent', 'Thursday is fine', '?bath'],
  ['To his brother, 03:14, sent', 'Do NOT sell. It will come back', '?crypto'],
  ['To a bookmaker, accepted', '500 on a draw. (It was a draw.)', '?bets'],
  ['To Uncle Vitya, sent', 'You\'ll have it by New Year', '?vitya'],
  ['From Uncle Vitya, read', 'Which New Year', '?vitya'],
  ['To his wife, sent', 'Tell your lawyer I have no fixed address now', '?lawyer'],
  ['To his wife, sent', 'Is she still there', '?mil'],
  ['To his cousin, sent', 'How\'s the heart', '?cousin'],
  ['To the seller, sent', 'Is it still floating', '?boat'],
  ['To the roofer, sent', 'Green. NOT dark green', '?roof'],
  ['To a friend, sent', 'You owe me a crate of beer', '?dare'],
  ['To the bride, not sent', 'Sorry, they took our phones for a bit', '?fled'],
  ['To a photographer, sent', 'When do we get the photos', '?wedding'],
  ['To the neighbour, sent', 'I know you moved it back. I have it on camera', '?fence'],
  ['To the seller, sent', 'Is the snowmobile still available', '?snow'],
  ['To a former customer, sent', 'The sauce recipe is 20,000. Final', '?kiosk'],
  ['To his sister, sent', 'Wrap the hives. Not with the good blanket', '?bees'],
  ['To the major, not sent', 'You were right about the onions', '?onions'],
  ['To the new colony librarian, not sent', 'I still have your book', '?library'],
  ['To barrack four, sent', 'Same food', '?barrack'],
  ['To a lawyer, sent', 'Does the six months include the bus', '?pardon'],
  ['To his sister, sent', 'Out in spring. Do not tell the neighbour', '?pardon'],
  ['Draft, no recipient', 'Day 1. Day 2. Day 2 again', '?pardon'],
  ['To a neighbour, not sent', 'Rent the bear to nobody', '?bear'],
];

/* ---- What it came to. Shown for the dead. ---- */

const PAID = [
  ['Meat grinder, potatoes, certificate. The driver needed the crate back.', ''],
  ['Onions and carrots. The buckets are to be returned.', ''],
  ['Three towels and a handshake. The handshake was for the camera.', ''],
  ['5,000,000 roubles, to a wife of nine days.', 'wife nokid 22-45 -oldwife -mil -wedding -lawyer -baby'],
  ['Refused. He is listed as absent without leave, which is cheaper.', ''],
  ['Pending. The claim needs the body. The body needs the claim.', ''],
  ['Collected in full, by a man with excellent copies of his documents.', ''],
  ['Paid to a father nobody in the family had met.', '19-42 mum nowife -orphan -dad'],
  ['A small white car. His mother does not drive.', 'mum nowife'],
  ['Claimed by two widows. Both have the certificate.', 'wife -wedding'],
  ['Rejected. Form 7 was submitted on form 6.', ''],
  ['A street will carry his name. It is a dead end; they are waiting for a better one.', ''],
  ['A school desk in his name. The portrait is to follow.', '19-45'],
  ['Firewood, two cubic metres, to the wrong village.', ''],
  ['Frozen fish, three kilos. A regional programme.', ''],
  ['The state inherits. It has been informed.', 'nomum nowife nokid'],
  ['Unclaimed. There is a shelf.', 'nowife nomum nokid'],
  ['His mother keeps it in a drawer. She has told no one which.', 'mum nowife'],
  ['A memorial football tournament. The side with his name went out in the group stage.', '19-45'],
  ['Delayed. The accountant who handles deaths has been sent forward.', ''],
  ['A medal, by post. Recipient must sign in person.', ''],
  ['His mother and his ex-wife are in court. He is exhibit three.', 'mum ex'],
  ['One payment, less one rifle and one blanket, both lost.', ''],
  ['Handed over on a stage. The deputy held on to the envelope until the flash.', ''],
  ['Ten percent. The rest is described as "travelling".', ''],
  ['The widow bought a coat. It is a good coat.', 'wife'],
  ['Zinc box, sealed, "do not open". They opened it. Wrong man. They kept him.', ''],
  ['The gym has cancelled his membership. It took a death certificate and six weeks.', '20-45 free'],
  ['A minute of silence, observed by phone.', ''],
  ['His grandchildren get a badge.', 'grand'],
  ['A plaque at his school, between the boiler room and the other plaques.', ''],
  ['Nothing yet. The hotline plays a waltz.', ''],
  ['The bank has it. The bank sent flowers and a balance.', '?loan'],
  ['The bank has written to his mother. It uses her first name.', '?loan mum'],
  ['Settled, except for the insurance against this.', '?loan'],
  ['The bathroom is finished.', '?bath'],
  ['Child support deducted at source. Remainder: 412 roubles.', '?alimony'],
  ['Both lawyers were satisfied. A first.', '?lawyer'],
  ['Uncle Vitya came to the funeral with a calculator.', '?vitya'],
  ['The clinic is asking who will be attending on Thursday.', '?teeth'],
  ['The pardon came through.', '?pardon'],
  ['Pardoned. He is free to go.', '?pardon'],
  ['One year of the five. The son is considering gums.', '?tuition'],
  ['The daughter has the phone. It is the better one.', '?phonegift'],
  ['His brother collected it. He was given two days\' leave to do so.', '?brother'],
  ['The boat went to someone who could swim.', '?boat'],
  ['A minute of silence at the plant. The line was not stopped.', '?plant'],
  ['The neighbour has the cat. Two spoons.', '?cat'],
  ['A snowmobile. Nobody in the family has a licence.', '?snow'],
  ['The fence has been moved back.', '?fence'],
  ['The roof is done. Dark green.', '?roof'],
  ['The bookmaker sent a wreath.', '?bets'],
  ['His brother put it into a coin with a cat on it.', '?crypto'],
  ['The horse has still not been paid for.', '?wedding'],
  ['Sixty-one tickets written off. The sixty-second is under review.', '?parking'],
  ['The mortgage is settled. The flat is quiet.', '?mortgage'],
  ['She married the best man.', '?fled'],
  ['His mother-in-law has the bedroom.', '?mil'],
  ['The friend delivered the beer. It was drunk at the grave, by the friend.', '?dare'],
];

/* The lines there is a photograph for, in assets/paid ('gift' lies with the
 * pockets). */
const PAID_PHOTO = {
  'Meat grinder, potatoes, certificate. The driver needed the crate back.': 'gift',
  'Onions and carrots. The buckets are to be returned.': 'onions',
  'Three towels and a handshake. The handshake was for the camera.': 'towels',
  'The widow bought a coat. It is a good coat.': 'coat',
  'Frozen fish, three kilos. A regional programme.': 'fish',
  'A school desk in his name. The portrait is to follow.': 'desk',
  'A street will carry his name. It is a dead end; they are waiting for a better one.': 'sign',
};
export const PAID_PHOTOS = Object.freeze(Object.values(PAID_PHOTO));

/* ---- His face, by age, and one for whoever came out of a colony. ---- */

const FACES = { young: 5, mid: 6, old: 5, zone: 2 };
const facesOf = (kind) => Array.from({ length: FACES[kind] }, (_, i) => `${kind}-${i + 1}`);
export const PORTRAITS = Object.freeze(Object.keys(FACES).flatMap(facesOf));
const kindOf = ({ age, facts }) => (facts.has('con') ? 'zone' : age < 28 ? 'young' : age < 44 ? 'mid' : 'old');

/* ---- What the clerk writes when he is alive and in the next room. ---- */

const PRISONER = [
  ['Asked for the wireless password before he asked for water.', ''],
  ['Describes being hunted as "a bit much".', ''],
  ['Has views on the soup.', ''],
  ['Snores. Two guards have requested transfer.', ''],
  ['Offered to fix the generator. It had been working.', ''],
  ['Corrected the spelling on this form.', ''],
  ['Complains of a knee. It is an old knee.', '30-58'],
  ['Told the medic he was holding it wrong.', ''],
  ['Is teaching the guards cards. They owe him twenty-six cigarettes.', ''],
  ['Never wanted to come. Has written this down on both sides of the paper and asked for more paper.', ''],
  ['Asked whether captivity counts towards his pension.', '45-58'],
  ['Rang his mother from our phone. She kept the duty officer for an hour and dictated what he will not eat.', 'mum'],
  ['His wife has been told. She asked if we could keep him until spring.', 'wife'],
  ['His ex-wife has been told. She laughed, then asked what he was wearing.', 'ex'],
  ['Refuses buckwheat.', ''],
  ['Asked for a receipt for his boots.', ''],
  ['Rated the evacuation three out of five.', ''],
  ['Sings.', ''],
  ['Calls the interpreter "boss". The interpreter has started to sit differently.', ''],
  ['Wants the pilot\'s name, for a complaint.', ''],
  ['Has asked which of us was flying. Nobody put a hand up.', ''],
  ['Ate four portions and called it average.', ''],
  ['Will not sleep near the door, the window or the stove. That leaves the table.', ''],
  ['Asked if he could keep a piece of the drone.', ''],
  ['Says he had seen us for ages. Nobody asked.', ''],
  ['Sleeps sitting up, facing the door.', ''],
  ['Asked if we were hiring.', '20-50'],
  ['Explained the coin to the interpreter for an hour. The interpreter has bought some.', '?crypto'],
  ['Asked who won.', '?bets'],
  ['Has drawn us the bathroom. Twice.', '?bath'],
  ['Our dentist can see him on Thursday.', '?teeth'],
  ['Says there must be a mistake, he is a driver.', '?driver'],
  ['Got the bed by the window. Says there is a draught.', '?window'],
  ['Wants to know if this voids the pardon. We said we would find out. We will not.', '?pardon'],
  ['Asked us not to tell his mother-in-law he is safe.', '?mil'],
  ['The cook says he was right about the onions.', '?onions'],
  ['Requests a photograph of the cat. The neighbour sent one. It is a different cat.', '?cat'],
  ['Asked if Uncle Vitya can get in here. We said no. He slept for fourteen hours.', '?vitya'],
];

/* ---- Men we have no file on. ---- */

const LOST = {
  escaped: [
    'No file. He is still using it.',
    'Name not known. He took it with him.',
    'Boot print, left, size 43.',
    'Owes us a drone.',
    'Dropped one glove. It has been entered as a glove.',
    'Somewhere a sergeant is marking him present.',
    'Will tell this story badly for years.',
    'Left faster than the rucksack suggested.',
    'He has until tomorrow, weather permitting.',
    'Stopped, lit a cigarette, went on.',
    'Did not look up once. We find that rude.',
    'To be continued by whoever is on shift.',
    'Height medium, build medium, direction away.',
    'Was last seen explaining it to someone on the radio, with one arm.',
  ],
  wounded: [
    'Last seen moving. About a metre a minute.',
    'Got two metres further. He calls it a position.',
    'He has a radio. He is being told to wait.',
    'Tourniquet on the wrong leg, then the right one.',
    'Crawling. He kept the rucksack.',
    'Waved at the second drone. It may have been a wave.',
    'The spotter had to go home for a battery. He did not.',
    'Red for seven metres, then just a groove.',
    'Lay down, thought about it, went on.',
    'Outcome to be entered in the spring.',
  ],
};

export const HANDS_UP = 'He had put his hands up.';

/* ---- One line on the order. ---- */

const INTEL = {
  /* The first sortie, flown at real pace. */
  washer: ['One washing machine. It has been told to hold the field.'],
  field: {
    1: [
      'One man, walking since six. Has not looked up yet.',
      'One set of prints going out. None coming back.',
      'Crossing open ground at an even pace, like a man with an appointment.',
      'One worm on a white sheet. Even you can find this one.',
      'Told this morning that the weather is too bad for drones. Set off.',
      'He is dressed for a different field.',
    ],
    2: [
      'Two men, ten metres apart, as taught. It has never helped.',
      'Two of them, sharing one pair of gloves.',
      'Two walking, one carrying. They swapped at the fence.',
      'They have stopped twice to argue about the map.',
      'Two worms, crossing. The one in front keeps looking at his feet. The one behind also looks at his feet.',
    ],
  },
  treeline: {
    1: [
      'Going tree to tree along the shelter belt. He believes in trees.',
      'One man under bare branches. The leaves went in November.',
      'Smoked at 07:40. Smoked at 08:05. Due another.',
      'Sat down behind the only trunk thinner than he is.',
    ],
    2: [
      'Somebody lit a fire for soup. Soup for two.',
      'Two in the trees. One keeps stopping to wait for the other.',
      'Two men, one rucksack, a long discussion about whose turn it is.',
      'They have been told the trees are safe by a man who is not in the trees.',
    ],
  },
  trench: {
    1: [
      'One man at home. He swept the snow off his doorstep, which is how we found it.',
      'A hole in the ground, occupied. The night crew could see him breathe.',
      'Sixteen days down there. Comes up to empty a bucket.',
      'He has put up a shelf.',
    ],
    2: [
      'Two in one hole. They take turns to be the one who looks out. Neither likes it.',
      'Two men, one candle, a radio, and a disagreement about the radio.',
      'Their relief was due on Sunday. They have tidied up for it.',
      'Two worms in one hole. One of them is a snorer, you can see it on the thermal.',
    ],
  },
  street: {
    1: [
      'A town for nine thousand. One man in it, and he has lost his way.',
      'He is looking for a shop that is open. It has been four years.',
      'One man, going from door to door. Nobody has told him.',
      'He waits at the crossing. There are no cars.',
    ],
    2: [
      'Two men, one empty town. They keep to the pavement.',
      'Two of them, looking for the town hall. It is the yellow one.',
      'They have taken the bus stop. No bus was hurt.',
    ],
  },
  moto: [
    'Two men on one motorcycle, doing seventy on ice. We may not be needed.',
    'One motorcycle, two men, one helmet.',
    'Same road, same hour, every day. Someone told them routine is good for morale.',
    'Two men, no lights. The passenger is navigating, and they have been past here twice.',
    'They have taken off the mirrors to save weight.',
  ],
  van: [
    'Bread van. There is bread in it. There are also two men in it.',
    'Two men in a van older than either of them. It stalls on hills.',
    'Rations going forward. They were told the road is clear. It is: nobody else would use it.',
    'Two in a grey UAZ with the back doors tied shut. We think it is onions.',
    'The heater is broken, so they drive with their hoods up. They will hear you late.',
  ],
  armour: [
    'Armour, two riding on the outside. They have seen the inside.',
    'One vehicle, two passengers, no tickets.',
    'It broke down here yesterday. They have got it going again, and look pleased.',
  ],
  /* True of a tank and not of a carrier. */
  tank: [
    'Somebody has welded a fence to it. The two men are sitting outside the fence.',
    'Three million dollars of vehicle. The two on the back got on for nothing.',
  ],
  lorry: [
    'A works outing. Two benches, eighteen men, one flask.',
    'Eighteen in an open truck. The canvas was needed elsewhere.',
    'They are being moved up together, to save diesel. It will.',
  ],
  any: {
    1: [
      'He rang home from the position. That is how it became the position.',
      'Order says "enemy concentration". It is one man.',
      'The night crew had him until four, when their battery ran out. His did not.',
    ],
    2: [
      'Order says "enemy group". It is two men and a thermos.',
      'One of them rang home from the position. That is how it became the position.',
      'The circle is approximate. The pencil was blunt.',
      'A villager reported them. She would like her ladder back.',
    ],
  },
};

/* ---- Shouts. No exclamation marks: the feed has no sound level. Marked
 * 'two', it is said to the other man; marked 'one', to nobody. ---- */

const SHOUTS = {
  spotted: [
    ['Птичка.', 'Bird.'], ['Слышишь?', 'Hear that?', 'two'], ['Тихо. Замри.', 'Quiet. Freeze.', 'two'], ['Воздух.', 'Air.'],
    ['Это наш?', 'Is it one of ours?', 'two'], ['Опять.', 'Again.'], ['Только не сегодня.', 'Not today.'], ['Жужжит что-то.', 'Something\'s buzzing.'],
    ['Ну вот.', 'Well, there it is.', 'one'], ['Мимо. Давай мимо.', 'Past. Go past.', 'one'],
  ],
  /* The same, by somebody who is being driven. */
  driven: [
    ['Газу.', 'Step on it.'], ['Не тормози.', 'Don\'t brake.'], ['Птичка. Сзади.', 'Bird. Behind us.', 'two'], ['Она быстрее не едет.', 'It doesn\'t go any faster.'],
    ['Держись.', 'Hold on.', 'two'], ['Не смотри. Рули.', 'Don\'t look. Steer.', 'two'], ['Только не заглохни.', 'Just don\'t stall.'], ['Воздух.', 'Air.'],
  ],
  shot: [
    ['Да стой ты.', 'Hold still.'], ['Кто так летает?', 'Who flies like that?'], ['Быстрый, гад.', 'Fast little bastard.'],
    ['Пустой. Я пустой.', 'Empty. I\'m empty.', 'two'], ['Ближе подпусти.', 'Let it get closer.', 'two'], ['Заело.', 'It\'s jammed.'],
  ],
  droneHit: [
    ['Попал. Видел?', 'Got it. Did you see?', 'two'], ['Запиши на меня.', 'Put that down as mine.', 'two'], ['Снимай, снимай.', 'Film it, film it.', 'two'],
    ['Попал. И никто не видел.', 'Got it. And nobody saw.', 'one'],
    ['Минус один.', 'That\'s one.'], ['А говорили, не собью.', 'And they said I couldn\'t.'],
  ],
  surrender: [
    ['Не надо. Не надо.', 'Don\'t. Don\'t.'], ['Сдаюсь.', 'I give up.'], ['Я повар.', 'I\'m a cook.'], ['Я тут случайно.', 'I\'m only here by accident.'],
    ['Всё, всё. Хватит.', 'All right. Enough.'], ['Куда идти?', 'Which way do I go?'], ['Я руки поднял.', 'My hands are up.'],
  ],
  /* Only for a man who takes his time over it: people.js. */
  died: [
    ['Мама.', 'Mum.'], ['Холодно.', 'Cold.'], ['Не вижу.', 'I can\'t see.'], ['Всё.', 'That\'s it.'], ['Обидно.', 'Not fair.'],
  ],
  dismount: [
    ['Прыгай.', 'Jump.'], ['Тормози.', 'Brake.'], ['В разные стороны.', 'Split up.', 'two'], ['Ключи оставь.', 'Leave the keys.'], ['Слезай, слезай.', 'Off, get off.'],
  ],
  shout: [
    ['Где он?', 'Where is it?'], ['Беги.', 'Run.', 'two'], ['Не беги.', 'Don\'t run.', 'two'], ['Не ко мне.', 'Not towards me.', 'two'], ['Отвали.', 'Get lost.'],
    ['Мне неделя осталась.', 'I\'ve got a week left.'], ['Господи.', 'Lord.'], ['Под дерево.', 'Under the tree.', 'two'], ['Нет меня.', 'I\'m not here.', 'one'], ['Уйди, я занят.', 'Go away, I\'m busy.'],
    ['Я тебя вижу.', 'I can see you.'], ['Батарейка сядет.', 'Its battery will die.'],
  ],
};

/* ---- Drawing lines from the pools. ---- */

function parse(text) {
  const c = { min: 0, max: 200, is: [], needs: [], not: [], gives: [] };
  for (const word of text.split(' ')) {
    if (word === '') continue;
    const years = /^(\d+)-(\d+)$/.exec(word);
    if (years) { c.min = Number(years[1]); c.max = Number(years[2]); }
    else if (word[0] === '+') c.gives.push(word.slice(1));
    else if (word[0] === '?') c.needs.push(word.slice(1));
    else if (word[0] === '=') c.is.push(word.slice(1));
    else if (word[0] === '-') c.not.push(word.slice(1));
    else c.is.push(word);
  }
  return c;
}

/* The condition is the last element of every entry. */
const entries = (list) => list.map((item) => ({ item, text: item[item.length - 2], ...parse(item[item.length - 1]) }));

const POOL = {
  before: entries(BEFORE), reason: entries(REASON), service: entries(SERVICE), pocket: entries(POCKET), message: entries(MESSAGE),
  paid: entries(PAID), prisoner: entries(PRISONER),
};
const PHOTO_POOL = Object.fromEntries(Object.entries(PHOTO).map(([name, list]) => [name, entries(list)]));

/* For tests/dossier.test.js and src/i18n/catalogue.js: how much there is, and
 * the raw text. More of it, from further down: MORE. */
export const MATERIAL = Object.freeze({
  names: [...new Set([...NAMES_YOUNG, ...NAMES_MIDDLE, ...NAMES_OLD])], initials: INITIALS, regions: REGIONS,
  before: BEFORE, reason: REASON, service: SERVICE, pocket: [...POCKET, ...Object.values(PHOTO).flat()], message: MESSAGE,
  paid: PAID, prisoner: PRISONER, lost: LOST, intel: INTEL, shouts: SHOUTS,
});

function fits(e, man) {
  return man.age >= e.min && man.age <= e.max && e.is.every((f) => man.facts.has(f))
    && e.needs.every((f) => man.facts.has(f)) && !e.not.some((f) => man.facts.has(f));
}

/* How often a line that answers an earlier one is taken when there is one. */
const CALLBACK = 0.65;

/* What nobody before him had, or all of it when that has run out. */
function unused(all, used, id = (each) => each) {
  const left = all.filter((each) => !used.has(id(each)));
  return left.length > 0 ? left : all;
}

function draw(rng, pool, man, { used, page }) {
  const open = pool.filter((e) => fits(e, man) && !used.has(e.text));
  const linked = open.filter((e) => e.needs.length > 0);
  const plain = open.filter((e) => e.needs.length === 0);
  const from = linked.length > 0 && (plain.length === 0 || rng.chance(CALLBACK)) ? linked : plain;
  /* A full truck has more men than there are lines: then some say the same. */
  const e = pickFrom(rng, from.length > 0 ? from : pool.filter((each) => fits(each, man)), page, ({ text }) => text);
  used.add(e.text);
  for (const f of e.gives) man.facts.add(f);
  return e.item;
}

/* ---- The man himself, before anything is said about him. ---- */

function makeMan(rng) {
  const age = rng.chance(0.25) ? rng.int(19, 26) : rng.int(25, 58);
  const facts = new Set();
  const roll = rng.float();
  let married = 'single';
  if (age >= 46) married = roll < 0.55 ? 'wife' : roll < 0.85 ? 'ex' : 'single';
  else if (age >= 30) married = roll < 0.55 ? 'wife' : roll < 0.8 ? 'ex' : 'single';
  else if (age >= 23) married = roll < 0.4 ? 'wife' : 'single';
  facts.add(married);
  if (married !== 'wife') facts.add('nowife');
  let child = null;
  if (married !== 'single' && age >= 25 && rng.chance(0.75)) {
    const years = rng.int(Math.max(3, age - 38), Math.max(3, Math.min(32, age - 21)));
    child = { girl: rng.chance(0.55), years };
    facts.add('kid').add(child.girl ? 'girl' : 'boy').add(years <= 10 ? 'small' : years <= 17 ? 'teen' : 'grown');
    if (years >= 24 && rng.chance(0.55)) facts.add('grand');
  } else {
    facts.add('nokid');
  }
  facts.add(rng.chance(age <= 40 ? 0.88 : age <= 52 ? 0.55 : 0.15) ? 'mum' : 'nomum');
  if (rng.chance(age <= 40 ? 0.7 : age <= 50 ? 0.3 : 0)) facts.add('dad');
  facts.add(age >= 22 && rng.chance(0.16) ? 'con' : 'free');
  return { age, facts, child };
}

function familyWords(man) {
  const out = [];
  if (man.facts.has('wife')) out.push(say('Wife.'));
  if (man.facts.has('ex')) out.push(say('Divorced.'));
  if (man.child?.girl) out.push(counted(man.child.years, null, 'Daughter, {n}.'));
  else if (man.child) out.push(counted(man.child.years, null, 'Son, {n}.'));
  if (man.facts.has('grand')) out.push(say('Grandchildren, two.'));
  if (man.facts.has('mum')) out.push(say('Mother.'));
  return out.length > 0 ? out.join(' ') : say('None given.');
}

/* told: { used, page }, what the other man of this hunt has already, and what
 * the player has read. */
function writeFile(rng, told) {
  const { used, page } = told;
  const man = makeMan(rng);
  const { age, facts } = man;
  const names = age < 28 ? NAMES_YOUNG : age < 45 ? NAMES_MIDDLE : NAMES_OLD;
  const first = rng.pick(unused(names, used));
  used.add(first);
  const region = rng.pick(unused(REGIONS, used));
  used.add(region);
  /* A picture is told apart from a word by its folder. */
  const picture = (folder, list) => {
    const path = (name) => `${folder}/${name}`;
    const name = pickFrom(rng, unused(list, used, path), page, path);
    used.add(path(name));
    return name;
  };
  const portrait = picture('portraits', facesOf(kindOf(man)));

  const before = draw(rng, POOL.before, man, told)[0];
  const reason = draw(rng, POOL.reason, man, told)[0];
  /* A dead father has no opinions about cars. */
  if (facts.has('orphan')) facts.delete('dad');
  const service = draw(rng, POOL.service, man, told)[0];

  /* The drawing shows a man, a girl and a woman, so it needs all three. */
  const canDraw = facts.has('girl') && facts.has('small') && !used.has('pockets/drawing');
  /* Nobody comes out of a penal colony with car keys, and there has to be
   * something to say about it. */
  const photos = ANYBODYS.filter((p) => !(p === 'keys' && facts.has('con')) && PHOTO_POOL[p].some((e) => fits(e, man)));
  const pocketImage = picture('pockets', canDraw && rng.chance(0.4) ? ['drawing'] : photos);
  if (pocketImage === 'drawing') facts.add('drawing');
  const pocket = [draw(rng, PHOTO_POOL[pocketImage], man, told)[0], draw(rng, POOL.pocket, man, told)[0]];

  const [messageTo, message] = draw(rng, POOL.message, man, told);
  const paid = draw(rng, POOL.paid, man, told)[0];
  const prisoner = draw(rng, POOL.prisoner, man, told)[0];
  const place = `${region} region`;
  return {
    name: say('{first} {initial}.', { first: term(first), initial: term(`${rng.pick(INITIALS)}##initial`) }),
    age, region: say(place), family: familyWords(man),
    before: say(before), reason: say(reason), service: say(service), pocket: pocket.map((text) => say(text)),
    pocketImage, messageTo: say(messageTo), message: say(message), paid: say(paid), prisoner: say(prisoner),
    paidImage: PAID_PHOTO[paid] ?? null, portrait, about: rng.pick(['before', 'reason', 'service']),
    keys: { before, reason, service, pocket, message, paid, prisoner },
    place, married: facts.has('wife'),
  };
}

/* What a random number is drawn for, and how often he has been here. */
const turned = (label, page) => (page?.turn > 0 ? `${label} ${page.turn}` : label);

export function makeFile(seed, id, page = null) {
  const told = { used: new Set(), page };
  const rng = createRng(seed, turned('dossier', page));
  let file = null;
  for (let i = 0; i <= id; i += 1) file = writeFile(rng.fork(`man ${i}`), told);
  return file;
}

/* The English of it, which is what the memory is told. */
export function lostKey(fate, seed, id, page = null) {
  const pool = LOST[fate] ?? LOST.escaped;
  /* More than one may have got away: count on from one start. */
  const at = (createRng(seed, turned(`lost ${fate}`, page)).int(0, pool.length - 1) + id * 3) % pool.length;
  if (!page) return pool[at];
  /* The ones shown longest ago, one for each of them. */
  const order = pool.map((_, i) => pool[(at + i) % pool.length]).sort((a, b) => page.last(a) - page.last(b));
  return order[id % order.length];
}

export const lostNote = (...args) => say(lostKey(...args));

export function intelLine(kind, count, seed, vehicle = null, page = null) {
  const rng = createRng(seed, 'intel');
  const n = count === 1 ? 1 : 2;
  const own = kind === 'armour' && vehicle === 'tank' ? [...INTEL.armour, ...INTEL.tank] : INTEL[kind];
  const mine = Array.isArray(own) ? own : own?.[n] ?? [];
  if (kind === 'washer') return pickFrom(rng, mine, page);
  /* What is said of anybody is said of one man or of two. */
  const any = count < 3 || !own ? INTEL.any[n] : [];
  if (page) return pickFrom(rng, [...mine, ...any], page);
  return rng.pick(!own || (any.length > 0 && rng.chance(0.2)) ? any : mine);
}

export function shout(situation, seed, n = 0, company = 2) {
  const not = company > 1 ? 'one' : 'two';
  const pool = (SHOUTS[situation] ?? SHOUTS.shout).filter(([, , who]) => who !== not);
  const start = createRng(seed, `shout ${situation}`).int(0, pool.length - 1);
  /* A step with no common factor visits every line before repeating one. */
  const step = pool.length % 3 === 0 ? (pool.length % 5 === 0 ? 7 : 5) : 3;
  const [ru, en] = pool[(start + Math.abs(n) * step) % pool.length];
  return { ru, en };
}

/* ---- The account. ---- */

/* One bird with its charge, dollars; and points, the unit's own currency. */
const BIRD_PRICE = 430;
const POINTS_DEAD = 12;
const POINTS_ALIVE = 120;

const SAME_MONEY = {
  1: ['a washing machine', 'four winter tyres', 'one night at a good hotel, no view', 'a pram', 'a mid-range vacuum cleaner', 'a parrot, with cage'],
  2: ['a sofa, delivered', 'a week by the sea, half board', 'a second-hand scooter', 'a bicycle nobody will ride', 'two washing machines'],
  3: ['a root canal, with crown', 'a 1998 hatchback', 'a small wedding', 'a very small bathroom', 'a headstone, engraved, up to 40 letters'],
};

const VEHICLE_ROW = {
  moto: ['Motorcycle', 'two instalments outstanding'],
  van: ['UAZ van', 'heater had just been fixed'],
  tank: ['T-72B3, {price}', 'struck off by one at {bird}'],
  shed: ['Shed, with tank, {price}', 'no planning permission'],
  apc: ['BTR-82A', 'eight wheels, to be shared out'],
  truck: ['Ural truck, open', 'benches, two, asked for back'],
  oldtank: ['Tank, light, 1931', 'the museum wants it back'],
};

const TANK_PRICE = 3000000;

const dollars = (n) => say('${n}', { n: number(Math.round(n)) });
const minutes = (s) => say('{min} min {sec} s', { min: Math.floor(s / 60), sec: String(Math.floor(s % 60)).padStart(2, '0') });
const flying = (n) => counted(n, null, 'Drones, {n} at {price}', { price: dollars(BIRD_PRICE) });
const flown = (time) => [say('Flying time'), minutes(time)];
/* What it is in the inventory. */
export const vehicleName = (type) => say(VEHICLE_ROW[type][0], { price: dollars(TANK_PRICE) });
const vehicleRow = (row) => row.map((text) => say(text, { price: dollars(TANK_PRICE), bird: dollars(BIRD_PRICE) }));

function tally(result) {
  const people = result.people ?? [];
  const fate = (f) => people.filter((p) => p.fate === f);
  const dead = fate('dead');
  return {
    people, dead, captured: fate('captured'), wounded: fate('wounded'), escaped: fate('escaped'),
    birds: Math.max(0, result.birdsUsed ?? 0),
    shamed: dead.some((p) => p.surrendered),
    wrecked: (result.strikes ?? []).some((s) => s.verdict === 'destroyed' || s.wrecks?.some((w) => w.verdict === 'destroyed')),
  };
}

function makeLedger(result, t, rng) {
  const time = result.flightTime ?? 0;
  /* A man was killed with his hands up: figures only. */
  if (t.shamed) {
    return [
      [flying(t.birds), dollars(t.birds * BIRD_PRICE)],
      flown(time),
      [say('Dead'), String(t.dead.length)],
      [say('Of these, surrendering'), String(t.dead.filter((p) => p.surrendered).length)],
    ];
  }
  const rows = [[flying(t.birds), dollars(t.birds * BIRD_PRICE)]];
  if (t.dead.length > 0) {
    rows.push([say('Per man, ours'), dollars((t.birds * BIRD_PRICE) / t.dead.length)]);
    rows.push(rng.pick([
      [say('Per man, theirs'), say('{price} up front', { price: dollars(21000) })],
      [say('Per man, theirs'), say('a bonus, a rifle, a bus ticket')],
      [say('Per man, theirs, if they pay'), dollars(61000)],
      [say('Per man, theirs, if listed as missing'), dollars(0)],
    ]));
  } else if (t.captured.length === 0) {
    rows.push([say('Per man'), rng.pick([say('cannot divide by zero'), say('not applicable'), say('to follow')])]);
  }
  if (result.things) rows.push([say('Things, written off'), say('{n} of {all}##how many of the men are dead, hurt or taken', { n: result.things.out, all: result.things.all })]);
  if (t.wrecked && VEHICLE_ROW[result.vehicle]) rows.push(vehicleRow(VEHICLE_ROW[result.vehicle]));
  if (t.captured.length > 0) {
    const alone = t.captured.length === 1;
    rows.push([say('Points, alive'), String(POINTS_ALIVE * t.captured.length)]);
    rows.push([alone ? say('Points, had he been dead') : say('Points, had they been dead'), String(POINTS_DEAD * t.captured.length)]);
    rows.push(rng.pick([
      [say('Soup'), alone ? say('one, then another') : t.captured.length === 2 ? say('two, then two more') : say('all of it')],
      [say('Blankets issued'), counted(t.captured.length, null, '{n}, grey')],
      [say('Guard'), say('three shifts a day until further notice')],
      [say('Cigarettes, requisitioned'), '11'],
    ]));
  } else if (t.dead.length > 0) {
    const points = { points: POINTS_DEAD * t.dead.length };
    rows.push(rng.pick([
      [say('Points credited'), say('{points}. A new drone is 14', points)],
      [say('Points credited'), say('{points}. A coffee machine is 90', points)],
      [say('Points credited'), say('{points}, less 2 for style', points)],
    ]));
  }
  const extra = [
    [say('Same money elsewhere'), say(rng.pick(SAME_MONEY[Math.min(3, Math.max(1, t.birds))]))],
    flown(time),
    [say('Operator wear'), say('not recorded')],
  ];
  if (t.dead.length > 0) {
    extra.push(
      [say('Flying / forms'), say('{flying} min / {forms} min', { flying: Math.max(1, Math.round(time / 60)), forms: 40 * t.dead.length })],
      [say('Condolences'), say('other department')],
    );
  } else {
    extra.push([say('Snow, disturbed'), counted(6 * Math.max(1, t.birds), null, '{n} square metres')], [say('Tea'), say('cold')]);
  }
  if (t.birds === 0) return [[say('Drones'), say('none##of drones, in the account')], ...extra.slice(2, 3), [say('Tea'), say('cold')]];
  while (rows.length < 6 && extra.length > 0) rows.push(extra.splice(rng.int(0, extra.length - 1), 1)[0]);
  return rows.slice(0, 6);
}

/* Closing lines: [text, when(result, tally), values(result, tally)]. Before any
 * of them comes what happened: remarks.js. */
const one = (t) => t.people.length === 1;
const CLOSING = [
  ['The snow will have covered it by four.'],
  ['Someone will be sent to look. That will be tomorrow\'s order.'],
  ['Footage approved. They have already picked the music.'],
  ['Dinner is at six.'],
  ['Entered under "worms". The form has no other column.'],
  ['His phone is ringing. Evidence has put it in a drawer.', (r, t) => one(t)],
  ['Signed, stamped and misfiled.'],
  ['Wash your hands. That is a regulation.'],
  ['The channel is asking for a better angle.'],
  ['Twenty-two thousand people will like this by morning.'],
  ['In the {region} they are already knocking at the next door.', (r, t) => t.dead.length === 1 && t.dead[0].file, (r, t) => ({ region: term(t.dead[0].file.place) })],
  ['Two birds left over. They do not keep.', (r, t) => t.birds === 1 && (r.birdsTotal ?? 3) === 3],
  ['The second one saw the first one. We mention it for completeness.', (r, t) => t.dead.length === 2 && t.birds > 1 && t.dead[0].bird !== t.dead[1].bird],
  ['Both on one bird. Accounts would like to shake your hand.', (r, t) => t.dead.length === 2 && t.birds === 1],
  ['It took the cold to finish it. The cold does not get points.', (r, t) => t.dead.some((p) => p.how === 'bled')],
  ['You may write to the widow. Nobody has.', (r, t) => one(t) && t.dead[0]?.file?.married],
  ['There are dogs at the wreck already. They like the heat.', (r, t) => t.wrecked],
  ['The next order is already on the printer. It is the same map.'],
];
const CLOSING_LIVE = [
  ['He has asked what time breakfast is.'],
  ['A live one. Twice the forms.'],
  ['Now we have to feed him.'],
  ['Command says well done. The cook says otherwise.'],
  ['He is in the back of the van, telling the driver which way to go.'],
  ['The exchange list is one name longer and one complaint longer.'],
  ['They sat him by the stove. He says it smokes.'],
];
const CLOSING_BOTH_LIVE = [
  ['They are not speaking to each other. The guards are enjoying it.'],
  ['Each says the other one surrendered first.'],
  ['Two for the exchange, if anybody wants them.'],
];
const CLOSING_MIXED = [
  ['One to bury, one to feed.'],
  ['He asked about the other one. We said it was paperwork.'],
  ['The living one wants the dead one\'s cigarettes. He has been told Monday.'],
];
const CLOSING_HALF = [
  ['One left. He knows what you sound like now.', (r, t) => t.escaped.length > 0],
  ['The survivor has been promoted, by arithmetic.', (r, t) => t.escaped.length > 0],
  ['One is walking back alone. He will be asked where the other one is.', (r, t) => t.escaped.length > 0],
  ['Leave the other for the night shift.'],
  ['The cold has been assigned the remainder.', (r, t) => t.wounded.length > 0],
  ['He is still out there. It is minus eleven.', (r, t) => t.wounded.length > 0],
  ['Half the job, full price.'],
];
const CLOSING_NOTHING = [
  ['No funerals. The quartermaster has questions.'],
  ['You have killed a field.', (r) => r.kind === 'field'],
  ['The snow was hit several times.', (r) => (r.strikes ?? []).filter((s) => s.kind === 'ground').length > 1],
  ['One drone, delivered. Nobody signed for it.', (r, t) => t.birds === 1],
  ['He finished his cigarette.', (r, t) => one(t) && t.wounded.length === 0],
  ['Over there they are writing this up as a victory.'],
  ['One tree, confirmed.', (r) => (r.strikes ?? []).some((s) => s.cause === 'tree' || s.kind === 'tree')],
  ['The house was empty. It is emptier.', (r) => (r.strikes ?? []).some((s) => s.cause === 'house' || s.kind === 'house')],
  ['He shot it down with a rifle older than you.', (r) => (r.strikes ?? []).some((s) => s.kind === 'shot')],
  ['The footage has been classified, out of kindness.'],
  ['He is still out there. It is minus eleven.', (r, t) => t.wounded.length === 1],
  ['They are still out there. It is minus eleven.', (r, t) => t.wounded.length > 1],
  ['Somebody\'s mother will never know how badly you fly.', (r, t) => t.wounded.length === 0],
];
/* Things were asked for, and there they lie; nobody was hurt over it. */
const CLOSING_THINGS = [
  ['No one was hurt. The inventory is in tears.'],
  ['Damages: all of it. Claims are taken on the thirtieth of February.'],
  ['Written off. The form for that was the only thing left standing.'],
];

const CLOSING_LEFT = [
  ['You left. So did they.', (r, t) => t.people.length > 1],
  ['You left. So did he.', (r, t) => one(t)],
  ['Recorded as a tea break.'],
  ['No reason given. There is a box for the reason.'],
  ['Weather, we will say. It was the weather.'],
];
/* More than two of them, and some are dead or taken. */
const CLOSING_CROWD = [
  ['There were {n} of them. The form has room for one.', () => true, (r, t) => ({ n: t.people.length })],
  ['The bus with the replacements has been asked to go twice.', (r, t) => t.dead.length > 8],
  ['Dinner had been ordered for all of them.'],
  ['Somebody had taken the register that morning. It was the last thing anybody finished.'],
  ['The driver had asked for a lighter load.', (r) => r.vehicle === 'truck'],
];
const CLOSING_FLAT = [['End of report.'], ['Report filed.'], ['No further entries.']];

function closingPool(result, t) {
  if (t.shamed) return CLOSING_FLAT;
  if (t.people.length > 2 && t.dead.length + t.captured.length > 0) return CLOSING_CROWD;
  if (t.captured.length > 0) {
    if (t.captured.length === t.people.length) return t.people.length > 1 ? CLOSING_BOTH_LIVE : CLOSING_LIVE;
    return t.dead.length > 0 ? CLOSING_MIXED : CLOSING_LIVE;
  }
  if (t.dead.length === 0 && result.things && result.outcome === 'cleared') return CLOSING_THINGS;
  if (t.dead.length === 0) return result.outcome === 'abandoned' ? CLOSING_LEFT : CLOSING_NOTHING;
  return t.dead.length === t.people.length ? CLOSING : CLOSING_HALF;
}

const CLOSINGS = {
  dead: CLOSING, taken: CLOSING_LIVE, bothTaken: CLOSING_BOTH_LIVE, mixed: CLOSING_MIXED,
  half: CLOSING_HALF, crowd: CLOSING_CROWD, nothing: CLOSING_NOTHING, things: CLOSING_THINGS, left: CLOSING_LEFT, flat: CLOSING_FLAT,
};
export const CLOSING_COUNT = Object.values(CLOSINGS).reduce((n, list) => n + list.length, 0);

/* A special that was cleared has a last line of its own, which goes before all
 * others while it is new. */
function specialLine(result, t, rng, page) {
  const lines = (result.outcome === 'cleared' && !t.shamed && specialById(result.sortie)?.words.closing) || [];
  const open = lines.map((line) => [line].flat()).filter(([key, when]) => (!when || when(result, t)) && !page?.resting(key));
  if (open.length === 0) return null;
  const [key] = pickFrom(rng, open, page, ([text]) => text);
  return { key, text: say(key) };
}

/* The last line, { key, text }. What happened goes first; then a line written
 * for exactly this ending, then one that fits any. Without a page the seed
 * decides between those two. A line that has been shown lately is not worth
 * showing: then there is none. */
function lastLine(result, t, rng, page) {
  const remark = huntRemark(result, rng);
  if (remark) return remark;
  const open = closingPool(result, t).filter(([key, when]) => (!when || when(result, t)) && (t.shamed || !page?.resting(key)));
  const exact = open.filter(([, when]) => when);
  const from = exact.length > 0 && (page || rng.chance(0.6)) ? exact : open;
  if (from.length === 0) return { key: '', text: '' };
  const [key, , values] = pickFrom(rng, from, page, ([text]) => text);
  return { key, text: say(key, values?.(result, t)) };
}

export function closing(result, seed, page = null) {
  if (result.kind === 'washer') return washerClosing(result, seed, page);
  const rng = createRng(seed, turned('closing', page));
  const t = tally(result);
  const { key, text } = specialLine(result, t, rng.fork('special'), page) ?? lastLine(result, t, rng, page);
  return { ledger: makeLedger(result, t, rng), line: text, key };
}

/* ---- The ladder: ten sorties, then everything. ---- */

const LEVEL_WORDS = {
  whitegoods: {
    title: 'White goods',
    order: 'One washing machine, taken from a flat, left in a field. Wanted for desertion.',
    adds: 'Flying, and hitting something',
  },
  standing: {
    title: 'Man, standing',
    order: 'One man. He was told to wait here. He was not told for what.',
    adds: 'A person',
  },
  footprints: {
    title: 'Size 43',
    order: 'It stopped snowing at six. He set off at seven. Follow the line.',
    adds: 'Footprints',
  },
  warm: {
    title: 'Body heat',
    order: 'Dusk, trees, one man. Everything else out there is colder than he is.',
    adds: 'The thermal camera',
  },
  hands: {
    title: 'Hands',
    order: 'He asked in writing to be captured. The form went to the wrong office.',
    adds: 'Come close and slow. He may give up',
  },
  two: {
    title: 'Plus one',
    order: 'Two men, one field. The second will see how you treat the first.',
    adds: 'Another one',
  },
  shooter: {
    title: 'Good eyesight',
    order: 'One man, one rifle, and he has practised. Do not stop to look at him.',
    adds: 'He shoots. Do not hover',
  },
  moto: {
    title: 'Two up',
    order: 'Two men on a motorcycle, still being paid for. Aim at where it will be.',
    adds: 'Something that moves',
  },
  van: {
    title: 'Delivery van',
    order: 'A UAZ and two men. Stop the van first. Then there are two men.',
    adds: 'A vehicle, then whoever gets out',
  },
  armour: {
    title: 'Forty-six tonnes',
    order: 'A tank, with two men on the roof. It is thick at the front and vain about it.',
    adds: 'Finding the soft part: roof, or rear',
  },
  open: {
    title: 'Open hunt',
    order: 'Whoever is out there, wherever they are. There is always somebody.',
    adds: 'Everything. It gets worse as you get better',
  },
};

/* The specials bring theirs along. */
const SAID_WORDS = Object.fromEntries([...Object.entries(LEVEL_WORDS), ...SPECIALS.map(({ id, words }) => [id, words])].map(([id, words]) => [id, {
  get title() { return say(words.title); },
  get order() { return say(words.order); },
  get adds() { return say(words.adds); },
}]));

export const levelWords = (id) => (Object.hasOwn(SAID_WORDS, id) ? SAID_WORDS[id] : SAID_WORDS.open);

/* ---- The washing machine. ---- */

const MITTEN = 'A child\'s mitten. It has been in there since the last wash.';
/* The owner only asks about it when it is there to be asked about. */
const ASKS = 'The owner has been informed. She asks about the mitten.';

const WASHER = {
  before: ['Cottons, forty degrees, nine years.', 'A family of four. Mostly towels.', 'Nights, on the cheap tariff.'],
  reason: [
    'Did not sign. Was signed for.', 'Two men and a handcart. They said it was going to the front, and it did.',
    'Taken in place of a television. There was no television.',
  ],
  service: [
    'Eleven days. Four positions, none with plumbing.', 'Carried further than the wounded.',
    'Exchanged twice, once for diesel. Left behind when the lorry was full of men.',
  ],
  drum: [
    MITTEN, 'Sock, one, grey. Not issue.', 'Coins, 14 roubles, clean.', 'Shirt button. No shirt.',
    'Bus ticket, washed. The fare is still readable.', 'Eleven hairpins.',
  ],
  message: ['DOOR OPEN', 'CHECK TAP', 'E18', 'END'],
  paid: [
    'The guarantee does not cover it.', 'Nothing. Appliances are not on the list.',
    'Struck off. The hose was missing; that is a separate form.',
  ],
  lost: ['Still out there. It will not go far.', 'At large, in the sense that it is large.', 'It has not moved. It is waiting for you to come back.'],
  closing: [
    'You have defeated a washing machine. The rest are harder.', 'It never saw it coming. It has a door on the wrong side for that.',
    'It was the only one out there with a guarantee.', 'Confirmed, one appliance. The form had no box for it. Now it has.',
  ],
  left: ['You were seen off by a washing machine.', 'It stood its ground. That is all it does.'],
};

export function washerFile(seed, again = 0, page = null) {
  const rng = createRng(seed, again === 0 ? 'washer' : `washer ${again}`);
  const pick = (list) => pickFrom(rng, list, page);
  const first = again === 0 ? MITTEN : pick(WASHER.drum);
  const second = pick(WASHER.drum.filter((t) => t !== first));
  const keys = {
    before: pick(WASHER.before), reason: pick(WASHER.reason), service: pick(WASHER.service), message: pick(WASHER.message),
    paid: [first, second].includes(MITTEN) ? ASKS : pick(WASHER.paid), lost: pick(WASHER.lost), pocket: [first, second],
  };
  return {
    name: say('Washing machine'), age: 9, region: say('A kitchen, third floor'), family: say('Dryer. Whereabouts unknown.'),
    before: say(keys.before), reason: say(keys.reason), service: say(keys.service),
    pocket: [say(first), say(second)],
    messageTo: say('On the display, blinking'), message: say(keys.message),
    paid: say(keys.paid), lost: say(keys.lost), about: 'reason', keys,
  };
}

function washerClosing(result, seed, page) {
  const rng = createRng(seed, turned('closing', page));
  const birds = Math.max(0, result.birdsUsed ?? 0);
  const done = result.outcome === 'cleared';
  const ledger = birds === 0 ? [[say('Drones'), say('none##of drones, in the account')]] : [[flying(birds), dollars(birds * BIRD_PRICE)]];
  if (birds > 0) ledger.push([say('Same money elsewhere'), counted(birds, 'a washing machine', '{n} washing machines')]);
  ledger.push(
    [say('Points credited'), done ? say('0. It was civilian') : '0'],
    [say('Load, last known'), say('5 kg, cottons')],
    flown(result.flightTime ?? 0),
  );
  const key = pickFrom(rng, done ? WASHER.closing : WASHER.left, page);
  return { ledger, line: say(key), key };
}

/* ---- The second operator: sits beside the pilot, watches the same picture,
 * has had this chair longer. Eight words at most: it is read in the air.
 * The second list is for the washing machine, where it differs. ---- */

export const OPERATOR = Object.freeze({
  halved: [['Smaller circle. I sharpened the pencil.', 'I have made the circle smaller.']],
  seen: [['There he is.', 'That one. Him.', 'There. The one with legs.'], ['There it is.', 'That one. The white one.', 'That is it. The square one.']],
  bush: [['That is him. Not the bush.', 'There. Between the trees.']],
  wentby: [['F as you go by. Not after.', 'Set it off beside him. F.'], ['F as you go by. Not after.', 'Set it off beside it. F.']],
  slow: [['Slow down. He may give up.', 'Slower. He wants to talk.']],
  hidden: [['He is behind something.', 'Go round. He is behind it.', 'He has found a tree.'], ['It is behind something.', 'Go round.']],
  corner: [['He is behind a house.', 'Round the corner. Mind the lamp post.', 'Up, over the roof, and down.']],
  thermal: [['Too dark. Try the thermal.', 'He is warm. The trees are not.']],
  broken: [['Lost him. Come round again.', 'The tree got in the way.'], ['Lost it. Come round again.']],
  hover: [['Do not hang there. He shoots.', 'Keep moving. He can count.']],
  lead: [['In front of it. Not at it.', 'Aim where it will be.']],
  hands: [['His hands are up. Your decision.', 'He is giving up. Up to you.']],
  soft: [['Not the front. The roof.', 'From behind. It is thin there.']],
  high: [['Lower. He is not up here.', 'You are very high. Come down.'], ['Lower. It is not up here.']],
});

export function operatorLine(situation, seed, n = 0, thing = false) {
  if (!Object.hasOwn(OPERATOR, situation)) return '';
  const pools = OPERATOR[situation];
  const pool = (thing && pools[1]) || pools[0];
  const start = createRng(seed, `operator ${situation}`).int(0, pool.length - 1);
  return pool[(start + Math.abs(n)) % pool.length];
}

/* ---- After an open hunt: how much harder the next one is. ---- */

export const HEAT_MAX = 5;
export const HEAT_LINES = Object.freeze({
  up: ['They have been told about you.', 'They are sleeping worse.', 'They have moved further back.', 'They now look up.'],
  top: ['They know the sound of you by name.', 'It does not get worse than this. For them.'],
  down: ['They have relaxed.', 'They are humming again.', 'They have stopped looking up.'],
  none: ['Nobody out there is worried.', 'They have not heard of you.'],
});

export function heatKey(before, after, seed, page = null) {
  const how = after > before ? 'up' : after < before ? 'down' : after >= HEAT_MAX ? 'top' : 'none';
  const key = pickFrom(createRng(seed, 'heat'), HEAT_LINES[how], page);
  return page?.resting(key) ? '' : key;
}

export function heatLine(before, after, seed, page = null) {
  const heat = { n: after, max: HEAT_MAX };
  const moved = after > before ? say('Heat up, {n} of {max}.', heat)
    : after < before ? say('Heat down, {n} of {max}.', heat) : say('Heat still, {n} of {max}.', heat);
  const key = heatKey(before, after, seed, page);
  return key ? `${moved} ${say(key)}` : moved;
}

/* ---- Between two birds. ---- */

const NEXT = {
  ground: ['You hit the field. The field is fine.', 'That was the ground. It is on the map.', 'He looked at the hole, then at the sky.'],
  tree: ['Tree, one. It was there first.', 'The tree is dead. It was not on the order.'],
  house: ['Nobody had lived there for years. Good.', 'You have improved a ruin.'],
  strayed: ['It flew off. It has not written.', 'Too high. Nobody lives up there.'],
  shot: ['He shot it down. He will be insufferable.', 'He has a story now. Do something about it.'],
  trigger: ['It went off near nobody.', 'A loud noise in a field. He is over there.'],
  vehicle: ['The vehicle is not going anywhere. They are.', 'They have got out to look at it.'],
  aboard: ['They did not stop to look.', 'It is still driving. It is now driving faster.'],
  left: ['You put it down and walked away from it. Take another.', 'That one was fine. Take another anyway.'],
  near: ['Close enough to ruin his hearing.', 'He felt that.', 'He is patting himself down. Everything is there.'],
  crawling: ['He is crawling. There is no hurry.', 'He is leaving a line in the snow. Follow the line.', 'Still moving, on the elbows.'],
  half: ['One left. He has seen how it goes.', 'One left, doing sums.', 'The other one has stopped to look. Then he stopped looking.'],
  fewer: ['Fewer than there were. The rest are counting.', 'They have stopped standing close together.'],
  kept: ['One is in the van. The other can see the van.', 'One is ours. The other is undecided.'],
};

export const nextLine = (...args) => {
  const key = nextKey(...args);
  return key && say(key);
};

/* The English of it; '' when there is nothing true to say: nobody is left out
 * there, or a thing was struck and no man was near. */
export function nextKey(strike, people, seed, page = null) {
  const list = people ?? [];
  const alive = list.filter((p) => p.health !== 'dead' && !p.captured);
  if (list.some((p) => p.health === 'dead' && p.surrendered)) return '';
  if (list.length > 0 && alive.length === 0) return '';
  const rng = createRng(seed, `next ${strike?.bird ?? 0}`);
  const nearest = typeof strike?.nearest === 'number' ? strike.nearest : strike?.nearest?.distance;
  let key = strike?.cause ?? strike?.kind ?? 'left';
  /* It went off, and that near to somebody. */
  const close = !strike?.dud && !['shot', 'left', 'strayed'].includes(key) && nearest !== undefined && nearest < 14;
  /* They are in it still, and it drives on. */
  const aboard = alive.length > 0 && alive.every((p) => typeof p.vehicle === 'number') && !(strike?.wrecks ?? []).some((w) => w.verdict !== 'damaged');
  if (list.length > 2 && alive.length > 1 && alive.length < list.length) key = 'fewer';
  else if (alive.some((p) => p.health === 'wounded' && typeof p.vehicle !== 'number')) key = 'crawling';
  else if (list.some((p) => p.health === 'dead')) key = 'half';
  else if (list.some((p) => p.captured)) key = 'kept';
  else if (aboard && (key === 'vehicle' || key === 'person' || close)) key = 'aboard';
  else if (key !== 'vehicle' && close) key = 'near';
  else if (key === 'prop') return '';
  const line = pickFrom(rng, NEXT[key] ?? NEXT.ground, page);
  return page?.resting(line) ? '' : line;
}

/* The rest of the raw text, for src/i18n/catalogue.js. */
export const MORE = Object.freeze({
  closings: CLOSINGS, next: NEXT, sameMoney: SAME_MONEY, vehicles: VEHICLE_ROW, levels: LEVEL_WORDS,
  washer: { ...WASHER, asks: [ASKS] },
});
