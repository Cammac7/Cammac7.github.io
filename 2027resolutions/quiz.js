/*
 * Trait list and per-rater group generator for the 2027 resolutions quiz.
 * Used by index.html in the browser; also loadable from Node for testing.
 * The trait names here must match the lists in apps-script/Code.gs.
 */
(function (root) {
  'use strict';

  var QUESTIONS = 10;
  var GROUP_SIZE = 4;

  var POSITIVE = [
    ['Honest', "Tells the truth, even when it's awkward"],
    ['Reliable', "Does what he says he'll do"],
    ['Kind', 'Genuinely cares about people'],
    ['Generous', 'Gives time, money and credit freely'],
    ['Patient', 'Stays calm when people or things are slow'],
    ['Good listener', 'Hears you out before responding'],
    ['Humble', "Doesn't need to be the smartest in the room"],
    ['Open-minded', 'Changes his mind given a good reason'],
    ['Considerate', 'Thinks about how his actions affect others'],
    ['Loyal', 'Shows up for his people'],
    ['Forgiving', 'Lets things go'],
    ['Appreciative', 'Notices what others do and says thanks'],
    ['Tactful', 'Delivers hard truths well'],
    ['Approachable', 'Easy to bring a problem to'],
    ['Calm', 'Steady under pressure'],
    ['Optimistic', 'Expects things to work out'],
    ['Warm', 'Makes people feel welcome'],
    ['Curious', 'Interested in other people and their ideas'],
    ['Self-aware', 'Understands his effect on others'],
    ['Present', "Fully there when you're together"],
    ['Playful', 'Fun to be around'],
    ['Courageous', 'Does the hard or uncomfortable thing'],
    ['Self-disciplined', 'Follows through on his own commitments'],
    ['Respectful', 'Treats everyone as an equal']
  ];

  var NEGATIVE = [
    ['Arrogant', "Thinks he's better than others"],
    ['Judgmental', 'Quick to form harsh opinions of people'],
    ['Self-centered', "Makes things about himself; doesn't ask about others"],
    ['Stubborn', "Won't budge once decided"],
    ['Defensive', 'Bristles at criticism'],
    ['Dismissive', "Brushes off others' ideas or feelings"],
    ['Impatient', 'Gets frustrated quickly'],
    ['Controlling', 'Needs things done his way'],
    ['Argumentative', 'Turns things into debates'],
    ['Insensitive', 'Misses how his words land'],
    ['Distracted', 'Half there, on his phone'],
    ['Talks over people', 'Interrupts or dominates the conversation']
  ];

  // Strengths and flaws never share a card: each card is all positive or all
  // negative, so flaws are compared with flaws and strengths with strengths.
  var NEGATIVE_CARDS = 3; // 12 slots: each of the 12 flaws once
  // The other 7 cards hold 28 slots: all 24 strengths + 4 repeats.

  var TRAITS = POSITIVE.map(function (t) {
    return { name: t[0], desc: t[1], negative: false };
  }).concat(NEGATIVE.map(function (t) {
    return { name: t[0], desc: t[1], negative: true };
  }));

  var BY_NAME = {};
  TRAITS.forEach(function (t) { BY_NAME[t.name] = t; });

  function isNegative(name) {
    return BY_NAME[name].negative;
  }

  function shuffle(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

  // Every trait of the given kind once, plus `extra` repeats going to the traits
  // shown least often so far across all raters (ties broken at random).
  function pickSlots(names, extra, counts, rng) {
    var ranked = names.map(function (name) {
      return { name: name, n: (counts && counts[name]) || 0, r: rng() };
    }).sort(function (a, b) { return (a.n - b.n) || (a.r - b.r); });
    var slots = names.slice();
    for (var i = 0; i < extra; i++) slots.push(ranked[i].name);
    return slots;
  }

  // Splits slots into cards of GROUP_SIZE with no trait twice on one card.
  function deal(slots, cardCount, rng) {
    for (var attempt = 0; attempt < 1000; attempt++) {
      var s = shuffle(slots.slice(), rng);
      var cards = [];
      var ok = true;
      for (var c = 0; c < cardCount && ok; c++) {
        var card = s.slice(c * GROUP_SIZE, (c + 1) * GROUP_SIZE);
        ok = card.every(function (t, i) { return card.indexOf(t) === i; });
        cards.push(card);
      }
      if (ok) return cards;
    }
    throw new Error('Could not build question groups');
  }

  // counts: { traitName: timesShownSoFar } from the server, or null for pure random.
  // Returns QUESTIONS arrays of GROUP_SIZE trait names, in display order.
  function makeGroups(counts, rng) {
    rng = rng || Math.random;
    var negNames = NEGATIVE.map(function (t) { return t[0]; });
    var posNames = POSITIVE.map(function (t) { return t[0]; });
    var posCards = QUESTIONS - NEGATIVE_CARDS;
    var negCards = deal(pickSlots(negNames, NEGATIVE_CARDS * GROUP_SIZE - negNames.length, counts, rng), NEGATIVE_CARDS, rng);
    var pos = deal(pickSlots(posNames, posCards * GROUP_SIZE - posNames.length, counts, rng), posCards, rng);

    // Start on a strengths card, then put one flaws card in each remaining third.
    var negAt = [1 + Math.floor(rng() * 3), 4 + Math.floor(rng() * 3), 7 + Math.floor(rng() * 3)];
    var groups = [];
    for (var q = 0; q < QUESTIONS; q++) {
      groups.push(negAt.indexOf(q) >= 0 ? negCards.shift() : pos.shift());
    }
    return groups;
  }

  var api = {
    QUESTIONS: QUESTIONS,
    GROUP_SIZE: GROUP_SIZE,
    TRAITS: TRAITS,
    BY_NAME: BY_NAME,
    NEGATIVE_CARDS: NEGATIVE_CARDS,
    isNegative: isNegative,
    makeGroups: makeGroups
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Quiz = api;
})(this);
