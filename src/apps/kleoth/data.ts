/* What the preview shows. Every meeting, person, company and product here is invented. */

export type Turn = [second: number, speaker: string, words: string];
export type Task = { owner: string; text: string; due?: string; done?: boolean };

export interface Written {
  title: string;
  people: string[];
  tldr: string;
  tasks?: Task[];
  checked?: { at: number; question: string; answer: string };
  overview?: string[];
  said?: [person: string, points: string[]][];
  transcript: Turn[];
}

export interface Meeting extends Partial<Written> {
  id: string;
  /** Day in December. */
  day: number;
  at: string;
  seconds: number;
  title: string;
  people: string[];
  cover?: string;
  look?: string;
  repeats?: string;
  russian?: boolean;
  state?: 'none' | 'working';
  /** What a transcription brings. */
  later?: Written;
}

export const TODAY = 22;

export const REPEATING: Record<string, string> = {
  checkin: 'Launch check-in',
  field: 'Field app planning',
  delivery: 'Планёрка доставки',
};

const task = (owner: string, text: string, due?: string): Task => ({ owner, text, due });

export const MEETINGS: Meeting[] = [
  {
    id: 'launch', day: 22, at: '13:30', seconds: 1563, title: 'Quillnest 3.0 launch day wrap-up', people: ['Wren', 'Pell'],
    cover: 'launch', look: 'Film poster',
    tldr: 'Quillnest 3.0 went live this morning and sign-ups beat the goal. The team keeps the banner up for a week and ships a small fix for the widget on Friday.',
    tasks: [
      task('You', 'Send the thank-you note to the beta testers', 'Wednesday'),
      task('Wren', 'Take the launch banner down after a week', 'next Tuesday'),
      task('Pell', 'Fix the empty note the widget opens on older phones', 'Friday'),
    ],
    overview: [
      'The call started with thanks all round: Quillnest 3.0 shipped at 9:00 without a rollback, the first major release in over a year. Wren shared the early numbers: 4,300 new sign-ups by lunchtime against a goal of 3,000.',
      'Pell went through the problems. The widget opens an empty note on older phones, and exported notebooks lose their cover colour. Neither blocks the release; both go into 3.0.1 on Friday.',
      'The team agreed to keep the launch banner until next Tuesday and to thank the beta testers by name.',
    ],
    said: [
      ['You', ['Writes to the beta testers']],
      ['Wren', ['4,300 sign-ups by lunchtime, the goal was 3,000', 'The banner stays until next Tuesday']],
      ['Pell', ['The widget opens an empty note on older phones', 'Both fixes go out on Friday']],
    ],
    transcript: [
      [4, 'Wren', 'We are live. No rollback, no red lights, and it is not even lunch.'],
      [72, 'Wren', 'Four thousand three hundred sign-ups so far. The goal for the whole day was three thousand.'],
      [205, 'You', 'What do people write? Anything about shared notebooks?'],
      [214, 'Pell', 'Mostly good. The one real bug is the widget: on older phones it opens an empty note.'],
      [388, 'Pell', 'I can fix the widget by Friday, together with the export colour.'],
      [640, 'Wren', 'Then the launch banner stays up until next Tuesday.'],
      [655, 'You', 'And I will write to the beta testers myself. They earned it.'],
    ],
  },
  {
    id: 'checkout', day: 22, at: '11:00', seconds: 2893, title: 'Обзор нового оформления заказа в приложении «Сытый ёж»', people: ['Злата', 'Леонид'],
    cover: 'checkout', look: 'One set', russian: true,
    tldr: 'Команда разобрала первые две недели нового экрана оформления заказа. Конверсия выросла, но люди путаются в выборе времени доставки; этот шаг решили упростить и вернуть кнопку повтора заказа.',
    tasks: [
      task('You', 'Нарисовать список из трёх ближайших вариантов доставки с кнопкой «другое время»', 'до четверга'),
      task('Леонид', 'Посмотреть записи сессий с крупным шрифтом, где обрезается цена доставки', 'к следующему обзору'),
      task('Злата', 'Вернуть кнопку повтора прошлого заказа на экран корзины', 'до 15 января'),
    ],
    checked: { at: 821, question: 'Насколько выросли отмены из-за времени доставки?', answer: 'С 4,1 до 5,5 процента за две недели после запуска, то есть на треть.' },
    overview: [
      'Встречу открыла Злата: новый экран оформления заказа работает у всех уже две недели. Конверсия из корзины в оплату выросла с 61 до 68 процентов, средний чек почти не изменился.',
      'Леонид показал записи сессий. Больше всего вопросов вызывает выбор времени доставки: люди не понимают, что слоты можно листать, и часто оставляют ближайший, а потом отменяют заказ.',
      'Карусель слотов заменят простым списком из трёх ближайших вариантов с кнопкой «другое время». Сначала его увидят десять процентов покупателей.',
    ],
    said: [
      ['You', ['Список из трёх вариантов вместо карусели']],
      ['Злата', ['Конверсия выросла с 61 до 68 процентов', 'Просит проверять изменения на части покупателей']],
      ['Леонид', ['Одиннадцать записей, где человек не понял, что слоты листаются']],
    ],
    transcript: [
      [3, 'Злата', 'Давайте начнём. Новый экран оформления у всех уже две недели, цифры наконец устоялись.'],
      [14, 'Злата', 'Из корзины в оплату доходит шестьдесят восемь процентов, было шестьдесят один.'],
      [62, 'You', 'Это по всем или только по новым?'],
      [66, 'Злата', 'По всем. Но новые прибавили сильнее, раньше они бросали на адресе.'],
      [742, 'Леонид', 'Сейчас включу запись. Вот человек открывает доставку, видит ближайшее время и сразу нажимает «Оплатить».'],
      [763, 'Леонид', 'Он не понял, что слоты можно листать. И через десять минут отменил заказ.'],
      [781, 'You', 'Тогда карусель здесь не работает. Давайте покажем три ближайших варианта списком и под ними кнопку «другое время».'],
      [796, 'Злата', 'Мне нравится. Только не на всех сразу. Сначала десять процентов, и смотрим, что с отменами.'],
      [1625, 'Злата', 'Теперь про повтор заказа. В отзывах просят вернуть кнопку.'],
      [2772, 'Злата', 'Тогда встречаемся через две недели, уже с цифрами.'],
    ],
  },
  {
    id: 'zoom', day: 21, at: '17:10', seconds: 1880, title: 'Recording · Zoom · Dec 21, 5:10 PM', people: [], state: 'none',
    later: {
      title: 'Moving the workshop to spring', people: [],
      tldr: 'The workshop moves from February to April. The room is free on the 14th, and the price stays the same.',
      tasks: [task('You', 'Write to the people who already have a ticket')],
      overview: ['The room in February is too small for the people who signed up. In April the larger one is free for a day, at the same price. Those who have a ticket hear about it first.'],
      transcript: [
        [3, 'Them', 'February is full, and the room holds twenty.'],
        [21, 'You', 'Then we move it. What about April?'],
        [34, 'Them', 'The fourteenth is free, the big room, same price.'],
        [58, 'You', 'Good. I will write to those who have a ticket first.'],
      ],
    },
  },
  {
    id: 'plan', day: 21, at: '15:00', seconds: 3130, title: 'Planning the offline sync for the Fernhollow field app', people: ['Odile', 'Bram', 'Tamsin'],
    tldr: 'The team planned the next six weeks of work on offline sync for the Fernhollow field app. Conflicts come first, the photo queue moves to the next cycle, and progress is reviewed every Tuesday.',
    tasks: [
      task('You', 'Test the database migration on a copy of 40 real devices', 'before shipping'),
      task('Bram', 'Write the “kept both versions” notice for text fields', '15 January'),
      task('Odile', 'Send the list of inspectors who lost edits'),
    ],
    overview: [
      'Odile opened with the numbers: inspectors lose about one edit in eight when they work without a signal. Almost all of it comes from the same note saved on two devices, not from photos.',
      'Bram suggested a rule that nobody can misread: the last writer wins, except in text fields, where the app keeps both versions and says so.',
      'The migration changes every local database, so it runs first on a copy of forty real devices.',
    ],
    said: [
      ['You', ['Wants the migration on a copy first']],
      ['Odile', ['Lost edits come from two saves of one note, not from photos']],
      ['Bram', ['The last writer wins, except in text fields']],
      ['Tamsin', ['The notice has to name the person and the time']],
    ],
    transcript: [
      [5, 'Odile', 'Let me start with the bad number: one edit in eight is lost when there is no signal.'],
      [48, 'Odile', 'And it is not the photos. It is the same note, saved on a phone and on a tablet.'],
      [312, 'Bram', 'Then the last writer wins, except in text fields. There we keep both and say so.'],
      [340, 'Tamsin', 'The notice should say who and when. Otherwise people will not trust it.'],
      [1105, 'You', 'The migration touches every local database. I want it on a copy first, forty real devices.'],
      [1130, 'Bram', 'Agreed. If one device has two unsynced notes, the migration must stop, not merge.'],
      [2210, 'Tamsin', 'So the photo queue waits for the next cycle?'],
      [2216, 'Odile', 'Yes. Conflicts first, photos after.'],
      [2980, 'You', 'Then every Tuesday we look at where we are.'],
    ],
  },
  {
    id: 'cafe', day: 21, at: '12:00', seconds: 3842, title: 'Ideas to welcome first-time visitors to the Nettlewick board-game café', people: ['Ines', 'Osric', 'Ida'],
    cover: 'cafe', look: 'One set',
    tldr: 'A shelf of ten easy starter games comes first, then a welcome card on every table and a quiet beginners’ night.',
    tasks: [
      task('You', 'Pick the ten easy games for the starter shelf', 'next week'),
      task('Osric', 'Choose a quiet weekday for the beginners’ night'),
      task('Ines', 'Draft the welcome card for every table', 'January'),
    ],
    overview: [
      'Ines described the problem: new visitors stand in front of four hundred boxes and leave after one coffee. Nobody wants to ask which game is easy.',
      'The favourite idea was a starter shelf at eye level with ten games that take under half an hour and need no rule book.',
    ],
    said: [
      ['You', ['The shelf stands at eye level, next to the door']],
      ['Ines', ['People look at four hundred boxes and freeze']],
      ['Osric', ['One shelf only for new visitors']],
      ['Ida', ['A card on the table: new here? Start with these']],
    ],
    transcript: [
      [8, 'Ines', 'People come in, look at four hundred boxes, and freeze.'],
      [190, 'Osric', 'What if one shelf is only for them? Ten games, nothing over half an hour.'],
      [214, 'You', 'At eye level, next to the door. And no rule books.'],
      [1270, 'Ida', 'A card on the table could say: new here? Start with these.'],
      [2405, 'Osric', 'For a beginners’ night we need a weekday when the room is half empty.'],
    ],
  },
  {
    id: 'checkin-21', day: 21, at: '09:30', seconds: 1080, title: 'Launch check-in', people: ['Wren', 'Pell'], repeats: 'checkin',
    cover: 'checkin', look: 'One set',
    tldr: 'Release is go for 9:00 tomorrow. The rollback plan was read out once more.',
    tasks: [task('Pell', 'Watch the sign-ups for the first hour', 'Tuesday')],
    overview: ['Everything on the list is ticked. If sign-ups fail for ten minutes, the release is rolled back without a discussion.'],
    said: [['Wren', ['Reads out the rollback plan']], ['Pell', ['Watches the sign-ups']]],
    transcript: [
      [4, 'Wren', 'Good morning. Shall we start with the list?'],
      [95, 'Pell', 'Everything is ticked. Shared notebooks have held since Wednesday.'],
      [260, 'Wren', 'If sign-ups fail for ten minutes, we roll back. No discussion.'],
    ],
  },
  {
    id: 'pell', day: 18, at: '16:30', seconds: 1690, title: '1:1 with Pell', people: ['Pell'],
    tldr: 'Pell wants to lead the 3.1 release. The decision waits until January, after the launch numbers settle.',
    tasks: [task('You', 'Decide who leads the 3.1 release', 'January')],
    transcript: [
      [4, 'Pell', 'Can we start with the next release? I would like to lead it.'],
      [37, 'You', 'I like that. Let us get the launch out first and decide in January.'],
      [610, 'Pell', 'Then I will write down how I would plan it.'],
    ],
  },
  {
    id: 'field-18', day: 18, at: '11:30', seconds: 2671, title: 'Field app planning', people: ['Odile', 'Bram'], repeats: 'field',
    tldr: 'Test the migration on a copy of 40 real devices first. Odile collects the devices, Bram compares the notes before and after.',
    tasks: [task('Bram', 'Write the script that compares notes before and after the migration')],
    transcript: [
      [5, 'Bram', 'I do not trust the migration on test data. Real devices are messier.'],
      [31, 'Odile', 'I can get copies from forty inspectors by Wednesday.'],
      [880, 'Bram', 'Then I will compare every note before and after.'],
    ],
  },
  {
    id: 'delivery-18', day: 18, at: '10:00', seconds: 860, title: 'Планёрка доставки', people: ['Мирон', 'Злата'], repeats: 'delivery', russian: true,
    tldr: 'Улицу у рынка закрыли до конца месяца, объезд через набережную. На дорогу закладываем десять минут больше.',
    transcript: [
      [4, 'Мирон', 'Улицу у рынка закрыли, едем через набережную.'],
      [52, 'Злата', 'Тогда добавляем десять минут ко времени доставки.'],
    ],
  },
  {
    id: 'widget', day: 17, at: '15:30', seconds: 2112, title: 'The size of the quick-capture widget', people: ['Wren', 'Ines'],
    tldr: 'The quick-capture widget keeps its small size. The larger one hides the notebook name, and nobody in the test used the extra space.',
    tasks: [task('Wren', 'Close the task for the large widget')],
    transcript: [
      [7, 'Wren', 'We tried the large widget with six people. Nobody used the extra space.'],
      [44, 'Ines', 'And it hides the name of the notebook. Keep the small one.'],
    ],
  },
  {
    id: 'meet', day: 16, at: '18:20', seconds: 1335, title: 'Recording · Google Meet · Dec 16, 6:20 PM', people: [], state: 'none',
    later: {
      title: 'Which day the bakery delivers', people: [],
      tldr: 'The bakery delivers on Mondays and Thursdays from January on, before eight.',
      transcript: [
        [2, 'Them', 'Mondays and Thursdays work for us, before eight.'],
        [19, 'You', 'Then let us start in January.'],
      ],
    },
  },
  {
    id: 'bags', day: 16, at: '16:00', seconds: 724, title: 'Paper bags for January', people: ['Ida'],
    tldr: 'One supplier, two sizes, delivery before the 10th of January.',
    tasks: [task('You', 'Confirm the order with the supplier')],
    transcript: [
      [5, 'Ida', 'Two sizes are enough. The big one never sells.'],
      [38, 'You', 'Then one supplier, and it has to be here before the tenth.'],
    ],
  },
  {
    id: 'checkin-16', day: 16, at: '09:30', seconds: 1117, title: 'Launch check-in', people: ['Wren', 'Pell'], repeats: 'checkin',
    tldr: 'Shared notebooks passed the load test.',
    transcript: [
      [4, 'Wren', 'Good morning. How did the load test go?'],
      [12, 'Pell', 'Twice the load we expect, and it stayed flat.'],
    ],
  },
  {
    id: 'field-11', day: 11, at: '11:30', seconds: 2640, title: 'Field app planning', people: ['Odile', 'Bram'], repeats: 'field',
    tldr: 'The background retry is fixed and goes out this week.',
    transcript: [
      [4, 'Odile', 'Good morning. Is the retry fixed?'],
      [95, 'Bram', 'It gave up after one try. Now it waits and tries again.'],
    ],
  },
  {
    id: 'delivery-11', day: 11, at: '10:00', seconds: 937, title: 'Планёрка доставки', people: ['Мирон', 'Злата'], repeats: 'delivery', russian: true,
    tldr: 'График на праздники собираем до вторника.',
    transcript: [
      [4, 'Мирон', 'Доброе утро, начнём с графика.'],
      [95, 'Злата', 'Кто хочет работать тридцать первого, пишите мне сегодня.'],
    ],
  },
  {
    id: 'covers', day: 10, at: '14:00', seconds: 2040, title: 'Notebook covers in the export', people: ['Wren', 'Ines'],
    tldr: 'The notebook cover keeps its colour in the export. The label on a dark cover becomes light.',
    transcript: [
      [4, 'Ines', 'People choose the cover first, then the name.'],
      [95, 'Wren', 'On the dark green cover you cannot read the title. That label has to be light.'],
    ],
  },
];

/** The call that can be recorded in the preview. */
export const CALL = {
  title: 'Fernhollow progress review', people: ['Odile', 'Bram', 'Tamsin'], app: 'Zoom', since: '15:06', microphone: 'MacBook Pro Microphone',
  /** The meeting under "Last time". */
  last: 'plan',
  checked: { at: 552, answer: '31 of 260 inspectors lost edits last week, about 12 percent.', more: '27 of them had saved the same note on two devices.' },
  later: {
    title: 'Fernhollow progress review', people: ['Odile', 'Bram', 'Tamsin'],
    tldr: 'The migration ran on forty copies without losing a note. The notice for text fields is ready, and the first ten inspectors get the new sync on Monday.',
    tasks: [
      task('You', 'Turn the new sync on for ten inspectors', 'Monday'),
      task('Odile', 'Tell the ten inspectors what changes', 'Friday'),
    ],
    checked: { at: 552, question: 'How many inspectors lost edits last week?', answer: '31 of 260, about 12 percent. 27 of them had saved the same note on two devices.' },
    overview: ['The migration ran on copies of forty devices, and every note was there afterwards. Two devices took more than a minute. The notice names the person and the time, as Tamsin asked.'],
    said: [
      ['You', ['Ten inspectors first, then everybody']],
      ['Odile', ['Knows ten who will say when something breaks']],
      ['Bram', ['Forty copies, no lost note']],
      ['Tamsin', ['The notice is ready']],
    ],
    transcript: [
      [3, 'Bram', 'Forty copies, and no lost note. Two devices needed more than a minute.'],
      [88, 'Tamsin', 'The notice is ready. It says who and when.'],
      [540, 'You', 'How many inspectors lost edits last week?'],
      [561, 'Odile', 'About thirty, and nearly all with a phone and a tablet.'],
      [702, 'You', 'Then ten of them get the new sync on Monday.'],
      [715, 'Odile', 'I know ten who will tell us when something breaks.'],
    ],
  } satisfies Written,
};

export interface Dictation {
  id: string; day: number; at: string; app: string; seconds: number; text: string; heard: string;
  russian?: boolean; failed?: boolean; working?: boolean; note?: string;
}

export const DICTATIONS: Dictation[] = [
  { id: 'd1', day: 22, at: '14:12', app: 'Mail', seconds: 14, text: 'Wren, congratulations to everyone on the launch. Keep the banner up for a week, and I will send the beta testers a thank-you note tomorrow.', heard: 'uh wren congratulations to everyone on the launch keep the banner up for two no for a week and um i will send the beta testers a thank you note tomorrow', note: 'cleaned up' },
  { id: 'd2', day: 22, at: '14:02', app: 'Slack', seconds: 6, text: 'Bram, please run the migration on the copy first, not on the real devices.', heard: 'Bram, please run the migration on the copy first, not on the real devices.' },
  { id: 'd3', day: 22, at: '12:20', app: 'Mail', seconds: 12, failed: true, text: 'Leonid, could you look at the recordings from Friday evening? Most of the cancelled orders are there.', heard: 'Leonid, could you look at the recordings from Friday evening? Most of the cancelled orders are there.' },
  { id: 'd4', day: 22, at: '11:52', app: 'Notes', seconds: 9, russian: true, text: 'Список слотов показываем десяти процентам и сравниваем отмены за две недели.', heard: 'Список слотов показываем десяти процентам и сравниваем отмены за две недели.' },
  { id: 'd5', day: 22, at: '09:41', app: 'Xcode', seconds: 5, text: 'Move the export button next to Share and keep the old shortcut.', heard: 'Move the export button next to Share and keep the old shortcut.' },
  { id: 'd6', day: 21, at: '16:02', app: 'TextEdit', seconds: 17, text: 'Decision log: the last writer wins, except in text fields, where we keep both versions and show a notice.', heard: 'decision log the last writer wins except uh in text fields where we keep both versions and and show a notice', note: 'cleaned up' },
  { id: 'd7', day: 21, at: '15:49', app: 'Safari', seconds: 6, text: 'The widget opens an empty note when the notebook was deleted on another device.', heard: 'The widget opens an empty note when the notebook was deleted on another device.' },
  { id: 'd8', day: 21, at: '11:05', app: 'Slack', seconds: 2, text: 'Yes, five is fine.', heard: 'Yes, five is fine.' },
  { id: 'd9', day: 18, at: '10:31', app: 'Slack', seconds: 5, text: 'Tamsin, can you share the list of the forty devices?', heard: 'Tamsin, can you share the list of the forty devices?' },
];

export interface Recording {
  id: string; day: number; at: string; seconds: number; size: string; title: string; picture: 'notebooks' | 'phone'; words: [second: number, words: string][];
}

export const RECORDINGS: Recording[] = [
  {
    id: 'r1', day: 21, at: '17:48', seconds: 38, size: '14 MB', title: 'Quick tour of shared notebooks', picture: 'notebooks',
    words: [
      [2, 'This is a shared notebook.'], [5, 'The small circles show who is in it.'], [10, 'You can write at the same time, and nobody loses a word.'],
      [19, 'The export keeps the cover colour now.'], [26, 'If something looks wrong, press Report and tell us in your own words.'],
    ],
  },
  {
    id: 'r2', day: 18, at: '15:20', seconds: 21, size: '8 MB', title: 'The widget opens an empty note', picture: 'phone',
    words: [[1, 'I delete the notebook on the tablet and come back to the phone.'], [9, 'Now I tap the widget, and there it is, nothing in it.']],
  },
];
