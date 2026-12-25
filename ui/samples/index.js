// One hand-made sample per built-in style: a short brief, the script, the scene file
// (ui/samples/<style id>.js) and a poster image. The Studio shows the posters wherever a
// style is chosen, can open any sample as a new short, and the same scene files are given
// to Claude as the worked example for their style.

import { XV } from './xv/data.js';

const beat = (start, end, role, screen, voice, visual) => ({ start, end, role, screen, voice, visual });

export const SAMPLES = {
  'style-kinetic-type': {
    name: 'Done beats perfect',
    posterAt: 1.6,
    brief: { topic: 'Why shipping something rough beats polishing forever', audience: 'People who make things', tone: 'Blunt, energetic', duration: 12 },
    script: {
      title: 'Done beats perfect', logline: 'Polish is a hiding place. Ship, then fix.', cta: '',
      beats: [
        beat(0, 1.9, 'hook', 'PERFECT IS A TRAP', 'Perfect is a trap.', 'Ink field; three stacked lines slam in, the last on an orange box.'),
        beat(1.9, 4.3, 'setup', 'YOU POLISH. NOBODY SEES IT.', 'You polish for weeks, and nobody sees it.', 'Wipe to a paper field; the middle line takes the box.'),
        beat(4.3, 6.7, 'point', 'SHIP THE ROUGH ONE', 'Ship the rough one.', 'Wipe to a full orange field with ink type.'),
        beat(6.7, 9.0, 'turn', 'FIX IT IN PUBLIC', 'Then fix it where people can see.', 'Back to ink; the second line takes the box.'),
        beat(9.0, 11.4, 'payoff', 'DONE BEATS PERFECT', 'Done beats perfect. Every time.', 'Paper field; the first word takes the box and holds.'),
      ],
    },
  },
  'style-explainer': {
    name: 'Why a minute has 60 seconds',
    posterAt: 8.6,
    brief: { topic: 'Why a minute has 60 seconds and an hour has 60 minutes', audience: 'Curious people who like quick history', tone: 'Clear, a little playful', duration: 18 },
    script: {
      title: 'Why a minute has 60 seconds', logline: 'Our clocks still run on a counting system from ancient Babylon.', cta: '',
      beats: [
        beat(0, 2.6, 'hook', 'WHY 60?', 'Why does a minute have sixty seconds?', 'A clock face draws itself tick by tick; the second hand starts to jump.'),
        beat(2.6, 6.6, 'setup', 'BABYLON COUNTED IN SIXTIES', 'Four thousand years ago, Babylon counted in sixties, not tens.', 'A clay tablet rises and fills with sixty wedge marks while a counter runs up.'),
        beat(6.6, 10.8, 'point', 'SIXTY SPLITS TWELVE WAYS', 'Sixty divides cleanly by twelve different numbers. Ten only manages four.', 'One circle is sliced into 2, 3, 4, 5, 6, 10 and 12 equal parts; the divisors light up.'),
        beat(10.8, 15, 'turn', 'THE FIRST SMALL PART', 'Astronomers cut the hour into sixty small parts, then cut each of those again.', 'A bar for one hour splits into 60; one piece drops down and splits into 60 again.'),
        beat(15, 17.6, 'payoff', 'MINUTE. SECOND.', 'First small part: the minute. Second small part: the second.', 'The Latin names appear on the two bars.'),
      ],
    },
  },
  'style-story-captions': {
    name: 'The keeper',
    posterAt: 6.4,
    brief: { topic: 'A lighthouse keeper who is never thanked', audience: 'Anyone who does quiet work', tone: 'Gentle, a little melancholy, hopeful at the end', duration: 15 },
    script: {
      title: 'The keeper', logline: 'The work nobody notices is sometimes the work that mattered most.', cta: '',
      beats: [
        beat(0, 3.2, 'hook', 'Every night, he lit the lamp.', 'Every night, he lit the lamp.', 'Dusk colours; a lighthouse on a headland, its beam starting to sweep.'),
        beat(3.2, 7.4, 'setup', 'For forty years, no ship ever thanked him.', 'For forty years, no ship ever thanked him.', 'The light drifts; the beam keeps turning.'),
        beat(7.4, 10.4, 'turn', 'He kept it burning anyway.', 'He kept it burning anyway.', 'A flash, then the palette turns to night and stars come out.'),
        beat(10.4, 14.4, 'payoff', 'He never knew: not one ship was lost.', 'He never knew: not one ship was lost.', 'Night holds; the beam sweeps across the stars.'),
      ],
    },
  },
  'style-countdown-list': {
    name: '3 easy morning wins',
    posterAt: 7.6,
    brief: { topic: 'Three small habits that make mornings easier', audience: 'Busy people', tone: 'Friendly and practical', duration: 13 },
    script: {
      title: '3 easy morning wins', logline: 'Three tiny changes, the best one last.', cta: '',
      beats: [
        beat(0, 2.2, 'hook', '3 EASY MORNING WINS', 'Three easy wins for tomorrow morning.', 'Red card; the title lands word by word.'),
        beat(2.2, 5.6, 'point', '3. LAY OUT CLOTHES TONIGHT', 'Three: lay out your clothes tonight. One less decision before coffee.', 'Orange card slides in; a giant 3 rolls up; a shirt pops in.'),
        beat(5.6, 9.0, 'point', '2. WATER BEFORE COFFEE', 'Two: a full glass of water before the coffee.', 'Blue card; a glass fills.'),
        beat(9.0, 13.0, 'payoff', '1. TEN MINUTES, NO PHONE', 'One: ten minutes with no phone. Let your head wake up first.', 'Green card; a sleeping phone.'),
      ],
    },
  },
  'style-stat-reveal': {
    name: '1% a day',
    posterAt: 9.6,
    brief: { topic: 'What getting 1% better every day adds up to in a year', audience: 'People building a habit', tone: 'Calm, factual', duration: 13, notes: 'Use only the arithmetic: 1.01^365 = 37.8 and 0.99^365 = 0.03.' },
    script: {
      title: '1% a day', logline: 'Compounding turns tiny daily gains into a 37-fold year.', cta: '',
      beats: [
        beat(0, 2.4, 'hook', '1%', 'One percent better, every day. What does a year of that add up to?', 'The figure counts up to 1%.'),
        beat(2.4, 7.0, 'point', '37.8×', 'It compounds. After 365 days you are almost thirty-eight times where you started.', 'A curve draws day by day while the figure counts to 37.8.'),
        beat(7.0, 10.4, 'turn', '0.03 vs 37.8', 'Slip one percent a day instead and you are left with three hundredths.', 'Two bars from one baseline: a sliver for 1% worse, a tower for 1% better.'),
        beat(10.4, 12.8, 'payoff', 'Small. Daily. Compounding.', 'Small. Daily. Compounding.', 'Three words, the last in green.'),
      ],
    },
  },
  'style-quote-minimal': {
    name: 'Fewer things',
    posterAt: 7.4,
    brief: { topic: 'A quiet thought about time and attention', audience: 'Anyone feeling busy', tone: 'Still, unhurried', duration: 10 },
    script: {
      title: 'Fewer things', logline: 'It is not time that is missing.', cta: '',
      beats: [
        beat(0, 3.0, 'hook', 'You don\u2019t need more time.', '', 'Pale sheet, slow drifting light; the first line fades up.'),
        beat(3.0, 5.2, 'turn', 'You need fewer things', '', 'The second line appears in italic terracotta.'),
        beat(5.2, 10.4, 'payoff', 'asking for it.', '', 'The last line, then a short rule; hold and fade.'),
      ],
    },
  },
  'style-news-flash': {
    name: 'Coffee machine back online',
    posterAt: 7.4,
    brief: { topic: 'A mock office bulletin: the coffee machine has been repaired', audience: 'Colleagues', tone: 'Deadpan newsreader', duration: 13 },
    script: {
      title: 'Coffee machine back online', logline: 'An office update delivered like breaking news.', cta: '',
      beats: [
        beat(0, 2.6, 'hook', 'COFFEE MACHINE BACK ONLINE', 'This just in: the coffee machine is back online.', 'label: UPDATE. Red bar draws, the headline card wipes out, a flash.'),
        beat(2.6, 5.8, 'setup', 'Repaired at 8:52 after a two-day outage.', 'It was repaired at eight fifty-two after a two-day outage.', 'label: WHAT HAPPENED'),
        beat(5.8, 9.0, 'point', 'Morning meetings had been running on tea.', 'Morning meetings had been running on tea.', 'label: WHY IT MATTERS'),
        beat(9.0, 12.6, 'payoff', 'Normal service expected by 9:15.', 'Normal service is expected by nine fifteen.', 'label: WHAT HAPPENS NEXT'),
      ],
    },
  },
  'style-paper-cutout': {
    name: 'Why is the sky blue?',
    posterAt: 8.9,
    brief: { topic: 'Why the sky is blue, for children', audience: 'Kids aged 5 to 9', tone: 'Friendly and curious, simple words', duration: 13 },
    script: {
      title: 'Why is the sky blue?', logline: 'Air bounces blue light around more than any other colour.', cta: '',
      beats: [
        beat(0, 3.0, 'hook', 'Why is the sky blue?', 'Why is the sky blue?', 'The sun peeks over the hill; a little round guy looks at it.'),
        beat(3.0, 6.4, 'setup', 'Sunlight is every colour', 'Sunlight looks white, but it is every colour mixed together.', 'Paper strips in rainbow colours fan out of the sun.'),
        beat(6.4, 9.8, 'point', 'Air bounces blue the most', 'When light hits the air, blue gets bounced around the most.', 'Blue paper bits hop all over the sky; the guy looks up.'),
        beat(9.8, 12.6, 'payoff', 'So blue comes from everywhere', 'So when you look up, blue comes at you from everywhere.', 'The sky sheet turns deeper blue; the guy jumps and waves.'),
      ],
    },
  },
  'style-photo-story': {
    name: 'One hill, three lights',
    posterAt: 10.6,
    assets: ['photo/hill-dawn.jpg', 'photo/hill-noon.jpg', 'photo/hill-night.jpg'],
    brief: { topic: 'How the same view changes from dawn to night', audience: 'People who like slow, calm videos', tone: 'Quiet and observant', duration: 13 },
    script: {
      title: 'One hill, three lights', logline: 'One place, three times of day.', cta: '',
      beats: [
        beat(0, 4.2, 'hook', 'Same hill.', 'The first light is the softest of the day.', 'hill-dawn.jpg full frame, slow push in toward the house.'),
        beat(4.2, 8.4, 'point', 'Same house.', 'By noon every colour is turned all the way up.', 'hill-noon.jpg as a tilted card over its own blur, drifting left.'),
        beat(8.4, 12.8, 'payoff', 'A different world.', 'After dark, one small window does all the work.', 'hill-night.jpg full frame, slow pull out from the lit window.'),
      ],
    },
  },
  'style-chat-story': {
    name: 'Wrong number',
    posterAt: 9.6,
    brief: { topic: 'A text sent to the wrong number on a birthday', audience: 'Anyone who likes a small kind story', tone: 'Warm, light', duration: 18 },
    script: {
      title: 'Wrong number', logline: 'A birthday message lands on a stranger\'s phone, and the stranger plays along.', cta: '',
      beats: [
        beat(0, 3.6, 'hook', "THEM: Hi Priya, it's Dad. New phone. Did the cake arrive?", "Hi Priya, it's Dad. New phone. Did the cake arrive?", 'Title above the phone card; a typing bubble, then the first grey bubble.'),
        beat(3.6, 6.0, 'setup', "ME: I think you have the wrong number. I'm not Priya.", "I think you have the wrong number. I'm not Priya.", 'A blue bubble pops in on the right.'),
        beat(6.0, 8.4, 'point', "THEM: Oh. Sorry! It's her birthday today.", "Oh. Sorry! It's her birthday today.", 'Typing dots, then the reply.'),
        beat(8.4, 10.9, 'point', 'ME: Then wish her a happy birthday from a stranger.', 'Then wish her a happy birthday from a stranger.', 'Blue bubble; the thread starts to slide up.'),
        beat(10.9, 12.9, 'turn', 'THEM: She says thank you, stranger.', 'She says thank you, stranger.', 'A longer pause on the typing dots first.'),
        beat(12.9, 15.4, 'turn', 'THEM: She also says you get the last slice.', 'She also says you get the last slice.', 'A second grey bubble straight after.'),
        beat(15.4, 18.0, 'payoff', 'ME: Best wrong number ever.', 'Best wrong number ever.', 'The last blue bubble; hold.'),
      ],
    },
  },
  'style-quiz-challenge': {
    name: 'Two questions',
    posterAt: 6.9,
    brief: { topic: 'Two quick science questions most people get wrong', audience: 'Trivia fans', tone: 'Playful, a little cheeky', duration: 18 },
    script: {
      title: 'Two questions', logline: 'A slow planet and a busy octopus.', cta: 'How many did you get?',
      beats: [
        beat(0, 1.8, 'hook', '2 QUESTIONS', 'Two questions. Four seconds each. No searching.', 'Gold headline on a purple field.'),
        beat(1.8, 8.6, 'point', 'Which planet has a day longer than its year? | Mars | *Venus | Jupiter | Mercury', 'Which planet has a day that is longer than its year? It is Venus.', 'Venus turns so slowly that one spin takes longer than one trip round the Sun.'),
        beat(8.6, 15.6, 'point', 'How many hearts does an octopus have? | One | Two | *Three | Eight', 'How many hearts does an octopus have? Three.', 'Two pump blood through the gills. The third serves the rest of the body.'),
        beat(15.6, 18.0, 'cta', 'HOW MANY DID YOU GET?', 'How many did you get?', 'Gold sign-off; a dare to send it on.'),
      ],
    },
  },
  'style-versus': {
    name: 'Notebook vs notes app',
    posterAt: 9.6,
    brief: { topic: 'Paper notebook against a notes app, in four rounds', audience: 'Students and people who plan their day', tone: 'Fair, quick, dry humour', duration: 16 },
    script: {
      title: 'Notebook vs notes app', logline: 'Four rounds, two points each, and the answer is to use both.', cta: '',
      beats: [
        beat(0, 2.4, 'hook', 'NOTEBOOK VS NOTES APP', 'Notebook or notes app? Four rounds.', 'The two halves slide in; the VS badge pops.'),
        beat(2.4, 5.0, 'point', 'FINDING IT AGAIN | Flip through pages | Search finds it | R', 'Finding it again. The app wins: you search.', 'First round; a point for the app.'),
        beat(5.0, 7.6, 'point', 'BATTERY | Never runs out | Dies at 2% | L', 'Battery. Paper never runs out.', 'Second round; a point for the notebook.'),
        beat(7.6, 10.2, 'point', 'STAYING FOCUSED | No notifications | One tap from chat | L', 'Focus. Paper has no notifications.', 'Third round; the notebook leads.'),
        beat(10.2, 13.0, 'turn', 'SHARING | Take a photo first | Send in a second | R', 'Sharing. The app sends it in a second.', 'Fourth round; level again.'),
        beat(13.0, 16.0, 'payoff', '2 : 2. USE BOTH', 'Two all. Catch it on the phone, think it through on paper.', 'A black verdict card over both halves.'),
      ],
    },
  },
  'style-timeline': {
    name: 'From wire to pocket',
    posterAt: 7.2,
    brief: { topic: 'The telephone in four dates, from the first patent to the smartphone', audience: 'Curious people who like quick history', tone: 'Clear, a touch of wonder', duration: 16 },
    script: {
      title: 'From wire to pocket', logline: 'It took 131 years to get from a wire on the wall to a computer in your pocket.', cta: '',
      beats: [
        beat(0, 2.0, 'hook', 'FROM WIRE TO POCKET', 'The phone in your pocket, in four dates.', 'Title card; the line appears.'),
        beat(2.0, 5.6, 'setup', '1876 | A VOICE DOWN A WIRE', 'Eighteen seventy-six. The telephone is patented, and every call needs a cable.', 'A desk telephone with a cord.'),
        beat(5.6, 9.2, 'point', '1973 | THE FIRST MOBILE CALL', 'Nineteen seventy-three. The first mobile call, on a handset the size of a brick.', 'The view travels down the line to a brick phone.'),
        beat(9.2, 12.8, 'point', '1992 | THE FIRST TEXT', 'Nineteen ninety-two. The first text message. Two words: Merry Christmas.', 'A speech bubble with three dots.'),
        beat(12.8, 16.4, 'payoff', '2007 | ALL SCREEN', 'Two thousand and seven. The keys disappear, and the phone becomes a computer.', 'A glass slab; app tiles pop in.'),
      ],
    },
  },
  'style-how-to-steps': {
    name: 'Overnight oats',
    posterAt: 9.9,
    brief: { topic: 'Overnight oats in four steps', audience: 'People with no time in the morning', tone: 'Friendly, practical', duration: 18 },
    script: {
      title: 'Overnight oats', logline: 'Two minutes tonight, breakfast done tomorrow.', cta: '',
      beats: [
        beat(0, 2.2, 'hook', 'OVERNIGHT OATS', 'Overnight oats. Four steps, two minutes tonight.', 'Title; an empty jar pops in.'),
        beat(2.2, 5.4, 'point', 'Half a cup of oats', 'Half a cup of rolled oats into a jar.', 'Oat flakes fall into the jar.'),
        beat(5.4, 8.6, 'point', 'Cover with milk', 'Cover them with milk. Any milk.', 'The milk level rises.'),
        beat(8.6, 11.8, 'point', 'A spoon of chia, then stir', 'Add a spoon of chia seeds and stir.', 'Seeds drop in; the jar wobbles as it is stirred.'),
        beat(11.8, 15.0, 'point', 'Lid on. Fridge overnight.', 'Lid on, and into the fridge overnight.', 'The lid drops on; a moon comes out.'),
        beat(15.0, 18.0, 'payoff', 'BREAKFAST IS READY', 'In the morning, breakfast is ready. Add fruit and eat it cold.', 'All four steps ticked.'),
      ],
    },
  },
  'style-whiteboard': {
    name: 'Why the Moon changes shape',
    posterAt: 14.9,
    brief: { topic: 'Why the Moon seems to change shape through the month', audience: 'Children aged 8 to 12 and their parents', tone: 'Patient, clear', duration: 19 },
    script: {
      title: 'Why the Moon changes shape', logline: 'The Moon is always half lit. We see that half from a different side each week.', cta: '',
      beats: [
        beat(0, 2.3, 'hook', 'Why does the Moon change shape?', 'Why does the Moon change shape?', 'The question is written and underlined in red.'),
        beat(2.3, 4.2, 'setup', 'sunlight', 'Sunlight always comes from one side.', 'Five yellow arrows from the right.'),
        beat(4.2, 7.4, 'setup', 'Earth', 'Here is the Earth, and the path the Moon takes round it.', 'A blue circle, then a dashed circle round it.'),
        beat(7.4, 9.4, 'point', 'new', 'When the Moon is between us and the Sun, we face its dark side.', 'A Moon on the right of the path, its lit half away from Earth.'),
        beat(9.4, 13.4, 'point', 'half, full', 'A week later we see half of the bright side. Another week, all of it.', 'Moons at the top and the left; red arrows show the view from Earth.'),
        beat(13.4, 15.4, 'point', 'half', 'Then half again, on the way back.', 'The fourth Moon at the bottom.'),
        beat(15.4, 19.0, 'payoff', 'The Moon is always half lit.', 'The Moon is always half lit. We just look at it from a different side.', 'The conclusion is written and boxed in blue.'),
      ],
    },
  },
  'style-code-terminal': {
    name: 'Undo your last commit',
    posterAt: 9.6,
    brief: { topic: 'How to undo the last Git commit without losing the work', audience: 'Developers in their first years', tone: 'Calm, exact', duration: 17 },
    script: {
      title: 'Undo your last commit', logline: 'A soft reset takes the commit back and leaves every change staged.', cta: '',
      beats: [
        beat(0, 2.2, 'hook', 'UNDO YOUR LAST COMMIT', 'Committed too early?', 'Headline; a terminal window pops in.'),
        beat(2.2, 6.9, 'setup', 'git commit -m "quick fix"', 'Three files went in, and one of them should not have.', '[main 3f2a1c9] quick fix / 3 files changed, 41 insertions(+)'),
        beat(6.9, 10.4, 'point', 'git reset --soft HEAD~1', 'This takes the commit back and keeps your work.', 'No output. A yellow marker sweeps behind --soft.'),
        beat(10.4, 14.5, 'turn', 'git status', 'Everything is still staged. Fix it and commit again.', 'Changes to be committed: modified app.js, modified api.js, new file notes.txt'),
        beat(14.5, 17.0, 'payoff', 'NOTHING IS LOST', 'A soft reset. Nothing is lost.', 'Green payoff line under the window.'),
      ],
    },
  },
  'style-product-promo': {
    name: 'Sunlist (an invented app)',
    posterAt: 7.9,
    brief: { topic: 'Launch advert for Sunlist, an invented to-do app that allows three tasks a day', audience: 'People whose to-do list never ends', tone: 'Bright, confident, short sentences', duration: 16 },
    script: {
      title: 'Sunlist', logline: 'Three tasks a day. No more.', cta: 'Get Sunlist free',
      beats: [
        beat(0, 3.0, 'hook', 'YOUR TO-DO LIST IS TOO LONG', 'Your to-do list is too long.', 'Big ink type on a sunny gradient.'),
        beat(3.0, 5.8, 'point', 'Pick three', 'Sunlist only lets you pick three tasks a day.', 'The phone rises in; three task rows appear.'),
        beat(5.8, 9.4, 'point', 'Swipe when done', 'Swipe when one is done. One move, no menus.', 'The rows are ticked off one by one.'),
        beat(9.4, 12.4, 'point', 'Start fresh tomorrow', 'And tomorrow starts clean. Yesterday does not follow you.', 'The rows slide away; a sun rises on the screen.'),
        beat(12.4, 15.5, 'cta', 'GET SUNLIST FREE', 'Three tasks a day. No more. Get Sunlist free.', 'The phone centres; a pill button pulses.'),
      ],
    },
  },
  'style-ranking-bars': {
    name: 'The five widest planets',
    posterAt: 13.9,
    brief: { topic: 'The five widest planets of the Solar System, by diameter at the equator', audience: 'Space fans of any age', tone: 'Clear, with a sense of scale', duration: 18, notes: 'Diameters: Jupiter 139,820 km, Saturn 116,460, Uranus 50,724, Neptune 49,244, Earth 12,742.' },
    script: {
      title: 'The five widest planets', logline: 'Earth just makes the list, and Jupiter is eleven Earths wide.', cta: '',
      beats: [
        beat(0, 2.2, 'hook', 'THE 5 WIDEST PLANETS', 'The five widest planets. Earth only just makes the list.', 'Big title over stars; it shrinks to a header.'),
        beat(2.2, 4.6, 'setup', '5 | EARTH | 12,742 km', 'Fifth: Earth. Twelve thousand seven hundred kilometres.', 'The bottom row slides in; a short blue bar.'),
        beat(4.6, 7.0, 'point', '4 | NEPTUNE | 49,244 km', 'Fourth: Neptune, almost four times wider.', 'A longer bar; the number counts up.'),
        beat(7.0, 9.4, 'point', '3 | URANUS | 50,724 km', 'Third: Uranus, a little wider still.', 'The third row.'),
        beat(9.4, 11.8, 'point', '2 | SATURN | 116,460 km', 'Second: Saturn, not counting the rings.', 'A long pale bar; a ring round its planet.'),
        beat(11.8, 14.6, 'turn', '1 | JUPITER | 139,820 km', 'First: Jupiter. Nearly a hundred and forty thousand kilometres.', 'The top row fills the whole track.'),
        beat(14.6, 18.0, 'payoff', '11 EARTHS FIT ACROSS JUPITER', 'You could line up eleven Earths across it.', 'The middle rows dim; eleven blue dots line up under the chart.'),
      ],
    },
  },
  'style-myth-or-fact': {
    name: 'Three things everyone knows',
    posterAt: 9.6,
    brief: { topic: 'Three things everyone "knows": the 10% brain, the goldfish memory and honey that never spoils', audience: 'Curious people who like being proved wrong', tone: 'Quick and a little smug', duration: 18 },
    script: {
      title: 'Myth or fact?', logline: 'Two things you were told are wrong. One odd one is true.', cta: 'Which one fooled you?',
      beats: [
        beat(0, 1.8, 'hook', 'MYTH or FACT?', 'Myth, or fact? Three quick ones.', 'Red MYTH and green FACT fill the frame.'),
        beat(1.8, 6.6, 'point', 'We only use 10% of our brains. | MYTH', 'We only use ten percent of our brains. Myth.', 'Brain scans show activity in almost every region, even while we sleep.'),
        beat(6.6, 11.4, 'point', 'Goldfish forget everything after three seconds. | MYTH', 'Goldfish forget everything after three seconds. Also a myth.', 'They remember for months, and can be trained to push a lever for food.'),
        beat(11.4, 16.2, 'turn', 'Honey never goes off. | FACT', 'Honey never goes off. That one is true.', 'Sealed honey keeps for thousands of years. It is too dry for microbes to grow.'),
        beat(16.2, 18.0, 'cta', 'WHICH ONE FOOLED YOU?', 'Which one fooled you?', 'White sign-off on the dark field.'),
      ],
    },
  },
  'style-podcast-clip': {
    name: 'Finish the draft',
    posterAt: 5.6,
    brief: { topic: 'A 15 second clip from a podcast interview with a novelist about finishing drafts', audience: 'Writers and anyone who starts more than they finish', tone: 'Warm, direct', duration: 16, notes: 'The speaker, Maya Okafor, and the show, The Small Hours, are made up for this sample.' },
    script: {
      title: 'Finish the draft', logline: 'Nobody remembers the drafts. They remember the one you finished.', cta: 'Full episode out now.',
      beats: [
        beat(0, 3.8, 'hook', 'Nobody remembers how many drafts you wrote.', 'Nobody remembers how many drafts you wrote.', 'Speaker card and show name; the waveform starts moving.'),
        beat(3.8, 7.4, 'point', 'They remember the one you finished.', 'They remember the one you finished.', 'Words light up as they are said.'),
        beat(7.4, 11.4, 'point', 'So finish badly. Finish late. But finish.', 'So finish badly. Finish late. But finish.', 'The ring round the avatar pulses with the voice.'),
        beat(11.4, 14.8, 'payoff', 'A finished draft can be fixed. An idea cannot.', 'A finished draft can be fixed. An idea cannot.', 'Last caption; the bars settle.'),
        beat(14.8, 16.0, 'cta', 'FULL EPISODE OUT NOW', '', 'Coral sign-off where the captions were.'),
      ],
    },
  },
  'style-map-journey': {
    name: '48 hours on the island',
    posterAt: 10.4,
    brief: { topic: 'A two-day loop round a small island: harbour, tea hills, waterfall, lighthouse beach', audience: 'Weekend travellers', tone: 'Easy-going, practical', duration: 18, notes: 'The island is invented for this sample and the map is not to scale.' },
    script: {
      title: '48 hours on the island', logline: 'Four stops, two nights, one ferry.', cta: 'Save this route.',
      beats: [
        beat(0, 1.8, 'hook', '48 HOURS ON THE ISLAND', 'Forty-eight hours on the island. Here is the route.', 'The island grows out of the sea under the title.'),
        beat(1.8, 5.4, 'setup', 'START | Harbour town | Land at nine. Coffee on the quay.', 'Land at the harbour at nine, and start with coffee on the quay.', 'South-west coast. The first pin drops.'),
        beat(5.4, 9.0, 'point', 'DAY 1 | Tea hills | Two hours up on the morning train.', 'Then two hours up into the tea hills on the morning train.', 'Inland, to the east. The dotted route climbs to the hills.'),
        beat(9.0, 12.6, 'point', 'DAY 2 | The falls | Swim before the buses arrive.', 'Day two: the falls. Swim before the buses arrive.', 'North-west of the hills.'),
        beat(12.6, 16.2, 'payoff', 'END | Lighthouse beach | Sunset, then the night ferry home.', 'End at the lighthouse beach for sunset, then take the night ferry home.', 'Far north-east tip.'),
        beat(16.2, 18.0, 'cta', 'SAVE THIS ROUTE', 'Save this route.', 'The whole route stays on the map.'),
      ],
    },
  },
  'style-before-after': {
    name: 'Same desk, ten minutes',
    posterAt: 6.2,
    brief: { topic: 'Tidying a messy desk in ten minutes: before and after', audience: 'People who work from home', tone: 'Encouraging, no nagging', duration: 15 },
    script: {
      title: 'Same desk, ten minutes', logline: 'Three small changes and the desk looks like someone else owns it.', cta: 'Start with the surface.',
      beats: [
        beat(0, 1.7, 'hook', 'SAME DESK. TEN MINUTES.', 'Same desk. Ten minutes apart.', 'White headline over the dimmed messy desk.'),
        beat(1.7, 3.6, 'setup', 'BEFORE', 'This was nine o’clock.', 'Grey wall, paper everywhere, sticky notes on the screen, old mugs, a loose cable.'),
        beat(3.6, 7.2, 'turn', 'BEFORE | AFTER', 'And this is ten past.', 'The handle slides to the middle and waits: left half messy, right half tidy.'),
        beat(7.2, 9.0, 'payoff', 'AFTER', 'Same desk.', 'The wipe finishes. Warm wall, clear surface, a plant, light from the left.'),
        beat(9.0, 13.0, 'point', 'Clear the surface | One tray for paper | Light from the side', 'Clear the surface. Give paper one tray. Put the light to one side.', 'Three numbered pills under the desk.'),
        beat(13.0, 15.0, 'cta', 'TEN MINUTES', 'Ten minutes. Start with the surface.', 'Dark headline on the warm wall.'),
      ],
    },
  },
  'style-flashcards': {
    name: 'Three Spanish words',
    posterAt: 9.9,
    brief: { topic: 'Three Spanish words that English needs a whole sentence for: madrugada, sobremesa, estrenar', audience: 'Beginners learning Spanish', tone: 'Friendly teacher', duration: 19 },
    script: {
      title: 'Three Spanish words', logline: 'One word each for the small hours, the talk after a meal and wearing something new.', cta: 'Say one out loud today.',
      beats: [
        beat(0, 1.8, 'hook', '3 SPANISH WORDS', 'Three Spanish words that English needs a whole sentence for.', 'Gold headline on teal.'),
        beat(1.8, 6.8, 'point', 'madrugada | mah-droo-GAH-dah | The hours between midnight and dawn.', 'Madrugada. The hours between midnight and dawn.', 'Llegamos de madrugada. = We arrived in the small hours.'),
        beat(6.8, 11.8, 'point', 'sobremesa | soh-breh-MEH-sah | Time spent talking at the table after a meal.', 'Sobremesa. The time you spend talking at the table after a meal.', 'La sobremesa duró dos horas. = The talk after lunch lasted two hours.'),
        beat(11.8, 16.8, 'point', 'estrenar | es-treh-NAR | To wear or use something for the first time.', 'Estrenar. To wear or use something for the very first time.', 'Hoy estreno zapatos. = Today I am wearing my new shoes for the first time.'),
        beat(16.8, 19.0, 'cta', '3 NEW WORDS', 'Three new words. Say one out loud today.', 'Gold sign-off.'),
      ],
    },
  },
  'style-comic-panels': {
    name: 'The printer',
    posterAt: 13.6,
    brief: { topic: 'A four-panel office comic: someone needs to print one page and the printer eats it', audience: 'Anyone who has used an office printer', tone: 'Dry', duration: 16 },
    script: {
      title: 'The printer', logline: 'One page. That was all.', cta: '',
      beats: [
        beat(0, 4.2, 'hook', 'MONDAY, 8:59 | One page. That is all I need.', 'Monday, one minute to nine. One page. That is all I need.', 'Wide yellow panel: a person at a desk, calm, a printer beside them.'),
        beat(4.2, 7.4, 'turn', 'ONE CLICK LATER | KRRK!', '', 'Blue panel: the printer shakes, crumpled paper, red light, a starburst sound effect.'),
        beat(7.4, 10.6, 'point', 'It ATE it.', 'It ate it.', 'Coral close-up: wide eyes, sweat drops.'),
        beat(10.6, 16.0, 'payoff', '9:47 | I will just email it.', 'Nine forty-seven. I will just email it.', 'Wide mint panel: the person smiling at a laptop, the jammed printer in the corner, THE END.'),
      ],
    },
  },
  'style-cartoon-story': {
    name: 'The seed',
    posterAt: 14.9,
    brief: { topic: 'A girl plants a seed, watches it all day and night, gives up, and it sprouts as she leaves', audience: 'Children and the adults reading with them', tone: 'Gentle, with a small smile at the end', duration: 18 },
    script: {
      title: 'The seed', logline: 'Some things only grow when you stop staring at them.', cta: '',
      beats: [
        beat(0, 3.4, 'hook', '', 'Mina planted one seed.', 'Mina walks in from the left across the hills, carrying a seed.'),
        beat(3.4, 5.2, 'setup', '', '', 'She bends down and drops the seed into a small mound of earth.'),
        beat(5.2, 9.5, 'point', '', 'She watched it all day. And all night.', 'She stands and stares. The sun sets, stars come out, the moon crosses, the sun returns.'),
        beat(9.5, 12.6, 'turn', '', 'Nothing. So she went home.', 'Her mouth turns down. She walks off to the right.'),
        beat(12.6, 16.0, 'payoff', '', 'It came up the moment she stopped staring.', 'A stem pushes up, two leaves unfold, a pink flower opens with a few sparkles.'),
        beat(16.0, 18.0, 'cta', 'GIVE IT TIME', 'Give it time.', 'White headline in the sky over the flower.'),
      ],
    },
  },
  'style-stick-figure': {
    name: 'The door',
    posterAt: 5.5,
    brief: { topic: 'Someone pushes with all their strength on a door marked PULL', audience: 'Anyone who has done it', tone: 'Silent comedy', duration: 17 },
    script: {
      title: 'The door', logline: 'Four seconds of pushing, one second of reading.', cta: 'Read the sign.',
      beats: [
        beat(0, 3.6, 'hook', 'The door', '', 'A stick figure runs in from the left and stops at a blue door in a brick wall. The sign above says PULL.'),
        beat(3.6, 7.4, 'point', 'push', '', 'It pushes: leaning hard, feet slipping, the door shaking, effort lines by its head.'),
        beat(7.4, 9.0, 'setup', '', '', 'It gives up and slumps, out of breath.'),
        beat(9.0, 10.6, 'turn', '? | !', '', 'A question mark. It looks up. The sign turns yellow and wobbles. An exclamation mark.'),
        beat(10.6, 14.2, 'payoff', '', '', 'It pulls, the door swings open, and it walks inside.'),
        beat(14.2, 17.0, 'cta', 'Read the sign.', 'Read the sign.', 'Hand-written line with a red underline.'),
      ],
    },
  },
  'style-clay-story': {
    name: 'Two jars',
    posterAt: 6.3,
    brief: { topic: 'A fable: two friends get one coin a day; one spends it, one drops it in a jar, and a year later the jar buys a bicycle', audience: 'Families, and anyone starting to save', tone: 'Warm, unhurried, no lecture', duration: 18, notes: 'A story, not financial advice. No amounts or rates.' },
    script: {
      title: 'Two jars', logline: 'One coin a day never looks like much.', cta: '',
      beats: [
        beat(0, 2.0, 'hook', 'DAY 1', '', 'Two clay characters at a table, each behind an empty glass jar.'),
        beat(2.0, 4.5, 'setup', 'DAY 1 | DAY 2', 'Rafi and Tara each got one coin a day.', 'A gold coin pops up over each of them every day.'),
        beat(4.5, 7.0, 'point', 'DAY 3 | DAY 4 | DAY 5', 'Rafi spent his. Tara dropped hers in a jar.', 'His coin flies off to the left. Hers falls into her jar and stays.'),
        beat(7.0, 10.8, 'point', 'DAY 365', 'Nothing much changed. For a whole year.', 'The day counter races to 365. Her jar fills to the top. His stays empty and he keeps glancing at hers.'),
        beat(10.8, 14.6, 'payoff', '', 'Then the jar bought a bicycle.', 'Her jar shakes and bursts into coins; a red clay bicycle pops up. His eyes go wide.'),
        beat(14.6, 18.0, 'cta', 'ONE COIN A DAY', 'One coin a day. It never looked like much.', 'Brown clay lettering above the two of them.'),
      ],
    },
  },
  'style-blocky-world': {
    name: 'One block a day',
    posterAt: 8.9,
    brief: { topic: 'Big things get built one small piece at a time, shown as a staircase of blocks', audience: 'People starting a long project or a new habit', tone: 'Upbeat, game-like', duration: 16 },
    script: {
      title: 'One block a day', logline: 'Nobody builds a staircase in one go.', cta: '',
      beats: [
        beat(0, 1.6, 'hook', 'HOW TO BUILD A STAIRCASE', 'How do you build a staircase to the sky?', 'White headline over a blue scrim; one grass block under it.'),
        beat(1.6, 10.4, 'point', 'DAY 1 | DAY 10', 'One block. Then the next one. Then the one after that.', 'Blocks drop in one by one: three up-left, three up-right, three up-left. A blocky climber hops onto each as it lands. A day counter ticks up.'),
        beat(10.4, 11.8, 'payoff', '', 'And one day you are standing at the top.', 'A red flag rises from the gold block, the climber jumps, square confetti falls.'),
        beat(11.8, 16.0, 'cta', 'ONE BLOCK A DAY', 'One block a day.', 'Dark blue headline under the staircase.'),
      ],
    },
  },
  'style-pixel-arcade': {
    name: 'Level 1: Monday',
    posterAt: 5.5,
    brief: { topic: 'A Monday at work as a retro platform game: emails and meetings to jump over, coffee to collect, a deadline as the boss', audience: 'Office workers', tone: 'Deadpan game parody', duration: 16 },
    script: {
      title: 'Level 1: Monday', logline: 'Three hurdles, three coins and one very large deadline.', cta: 'Follow for level 2.',
      beats: [
        beat(0, 1.6, 'hook', 'LEVEL 1 | MONDAY', 'Level one. Monday.', 'Title card over the level; the hero stands ready.'),
        beat(1.6, 10.6, 'point', 'EMAIL | +100 | MEETING | +100 | EMAIL | +100', 'Jump the email. Grab a coffee. Jump the meeting. Keep moving.', 'The hero runs; the world scrolls. Three hurdles to jump, three gold coins to collect, the score climbs.'),
        beat(10.6, 13.4, 'turn', 'DEADLINE | !', 'And then, the deadline.', 'The scroll stops. A big purple boss drops from the top right; the screen shakes; an exclamation mark blinks over the hero.'),
        beat(13.4, 16.0, 'cta', 'TO BE CONTINUED | FOLLOW FOR LEVEL 2', 'To be continued.', 'Black bars close in from top and bottom.'),
      ],
    },
  },
  'style-satisfying-loop': {
    name: 'One more ball',
    posterAt: 10.5,
    brief: { topic: 'Balls bouncing in a ring: every time the white ball lands, a new coloured ball joins', audience: 'Anyone scrolling', tone: 'Calm, hypnotic', duration: 16 },
    script: {
      title: 'One more ball', logline: 'One rule, twenty-odd balls.', cta: 'How many did you count?',
      beats: [
        beat(0, 2.0, 'hook', 'Every time the white ball lands, a new one joins.', 'Every time the white ball lands, a new one joins.', 'One white ball drops inside a glowing ring.'),
        beat(2.0, 14.2, 'point', '', '', 'Each time the white ball hits the ring, a coloured ball appears at the centre, up to 24. Trails, flashes on the ring, a counter underneath.'),
        beat(14.2, 16.0, 'cta', 'How many did you count?', 'How many did you count?', 'The question replaces the rule; the balls keep going.'),
      ],
    },
  },
  'style-avatar-story': {
    name: 'The new player',
    posterAt: 10.7,
    voice: true,
    brief: { topic: 'A new player takes an obstacle course one jump at a time while the top player rushes and falls in the lava', audience: 'Young gamers', tone: 'Playful, with a small lesson', duration: 26 },
    script: {
      title: 'The new player', logline: 'Slow is smooth. Smooth is fast.', cta: '',
      beats: [
        beat(0, 4.4, 'hook', 'THE NEW PLAYER', 'A new player joined the hardest obby in the game.', 'Two blocky players on the green start platform over lava. The title fades in and out.'),
        beat(4.4, 8.4, 'setup', 'Hi! | Too slow, rookie!', 'Blaze, the top player, laughed. Too slow, rookie!', 'The rookie waves. Blaze, in purple with a gold crown, laughs.'),
        beat(8.4, 13.0, 'turn', 'That was lag.', 'Blaze sprinted ahead, jumped too far, and fell in the lava.', 'Blaze runs, clears two platforms, overshoots the small red one and sinks. He pops back at the start, dizzy.'),
        beat(13.0, 18.0, 'point', 'STAGE 2 / 3 | STAGE 3 / 3', 'The rookie took one jump at a time. Slow, but never down.', 'The rookie jumps platform by platform with a pause before each. The camera follows.'),
        beat(18.0, 22.6, 'payoff', 'FINISHED | You can do it!', 'At the finish, the rookie turned back and waited for Blaze.', 'Under the checkered arch the rookie turns and waves. Blaze comes through the course carefully.'),
        beat(22.6, 26.0, 'cta', 'SLOW IS SMOOTH. | SMOOTH IS FAST.', 'Slow is smooth. Smooth is fast.', 'Both cheer under the arch, confetti falls, two lines of big type.'),
      ],
    },
  },
};

// Every style of the explainer-video collection gets a generated preview: one shared scene
// (xv/template.js) drawn in the style's own palette, with the motif of its group and its uses.
const r1 = (v) => Math.round(v * 10) / 10;
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
for (const d of XV) {
  const end = r1(2.6 * (d.best.length + 1) + 3.6);
  SAMPLES[`xv-${d.id}`] = {
    name: d.title, posterAt: 4, generated: true, data: d,
    brief: { topic: d.tagline, audience: `People who watch ${lower(d.group)}`, tone: 'In the manner of the style', duration: Math.round(end), notes: 'A generated preview of the style: its palette, the motif of its group and what it is best for.' },
    script: {
      title: d.title, logline: d.tagline, cta: '',
      beats: [
        beat(0, 2.6, 'hook', d.title.toUpperCase(), `${d.title}.`, `The title over the ${lower(d.group)} motif, in the style's palette.`),
        ...d.best.map((p, i) => beat(r1(2.6 * (i + 1)), r1(2.6 * (i + 2)), 'point', p, `Made for ${lower(p)}.`, 'The motif keeps moving; the point sits on a card.')),
        beat(r1(2.6 * (d.best.length + 1)), end, 'cta', d.tagline, d.tagline, 'The tagline over a row of palette chips.'),
      ],
    },
  };
}

const url = (p) => new URL(p, import.meta.url);

export const hasSample = (styleId) => Object.prototype.hasOwnProperty.call(SAMPLES, styleId);
export const posterUrl = (styleId) => (hasSample(styleId) && !SAMPLES[styleId].generated ? url(`posters/${styleId}.jpg`).href : null);
/** A small picture of a generated preview, and the group of the collection it belongs to, or null. */
export const thumbUrl = (styleId) => (hasSample(styleId) && SAMPLES[styleId].generated ? url(`posters/xv/${styleId}.jpg`).href : null);
export const sampleGroup = (styleId) => (hasSample(styleId) && SAMPLES[styleId].generated ? { key: SAMPLES[styleId].data.station, title: SAMPLES[styleId].data.group } : null);
/** The colours of a style whose sample is a generated preview, or null. */
export const samplePalette = (styleId) => (hasSample(styleId) && SAMPLES[styleId].generated ? SAMPLES[styleId].data.palette : null);

/** Everything needed to open a style's sample: brief, script, scene source and picture bytes. */
export async function loadSample(styleId) {
  const s = SAMPLES[styleId];
  if (!s) throw new Error('This style has no sample.');
  const scene = s.generated
    ? `const STYLE = ${JSON.stringify(s.data)};\n${await (await fetch(url('xv/template.js'))).text()}`
    : await (await fetch(url(`${styleId}.js`))).text();
  const assets = [];
  for (const path of s.assets || []) {
    const res = await fetch(url(path));
    assets.push({ name: path.split('/').pop(), bytes: new Uint8Array(await res.arrayBuffer()) });
  }
  return { ...s, scene, assets };
}
