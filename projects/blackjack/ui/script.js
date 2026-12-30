
(() => {
  "use strict";

  const STORAGE_KEY = "pixelera-blackjack-v1";
  const STARTING_BALANCE = 1000;

  const SUITS = [
    { name: "Spades", symbol: "♠", color: "black" },
    { name: "Hearts", symbol: "♥", color: "red" },
    { name: "Diamonds", symbol: "♦", color: "red" },
    { name: "Clubs", symbol: "♣", color: "black" }
  ];

  const RANKS = [
    "A", "2", "3", "4", "5", "6", "7",
    "8", "9", "10", "J", "Q", "K"
  ];

  const $ = id => document.getElementById(id);

  const els = {
    balance: $("balance"),
    wager: $("wager"),
    shoeCount: $("shoeCount"),
    dealerCards: $("dealerCards"),
    playerCards: $("playerCards"),
    dealerTotal: $("dealerTotal"),
    playerTotal: $("playerTotal"),
    dealerNote: $("dealerNote"),
    playerNote: $("playerNote"),
    statusText: $("statusText"),
    roundLabel: $("roundLabel"),
    hit: $("hitBtn"),
    stand: $("standBtn"),
    double: $("doubleBtn"),
    newRound: $("newRoundBtn"),
    resultBanner: $("resultBanner"),
    resultText: $("resultText"),
    games: $("gamesStat"),
    wins: $("winsStat"),
    losses: $("lossesStat"),
    pushes: $("pushesStat"),
    blackjacks: $("blackjacksStat"),
    streak: $("streakStat"),
    rulesDialog: $("rulesDialog"),
    resetDialog: $("resetDialog")
  };

  const defaultData = () => ({
    balance: STARTING_BALANCE,
    stats: {
      games: 0,
      wins: 0,
      losses: 0,
      pushes: 0,
      blackjacks: 0,
      currentStreak: 0,
      bestStreak: 0
    }
  });

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);

      if (!raw) return defaultData();

      const parsed = JSON.parse(raw);
      const defaults = defaultData();

      const balance = Number(parsed.balance);

      const stats = {
        ...defaults.stats,
        ...(parsed.stats || {})
      };

      if (!Number.isFinite(balance) || balance < 0) {
        return defaults;
      }

      for (const key of Object.keys(defaults.stats)) {
        if (!Number.isInteger(Number(stats[key])) ||
            Number(stats[key]) < 0) {
          stats[key] = 0;
        } else {
          stats[key] = Number(stats[key]);
        }
      }

      return {
        balance: Math.floor(balance),
        stats
      };

    } catch {
      return defaultData();
    }
  }

  let data = loadData();

  let deck = [];
  let player = [];
  let dealer = [];

  let wager = 0;
  let roundNumber = 0;

  let phase = "idle";
  let busy = false;
  let dealerRevealed = false;

  function saveData() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ ...data, balance: data.balance + (data.pending || 0), pending: 0 })
      );
    } catch (error) {
      console.warn("Could not save Blackjack data:", error);
    }
  }

  // Create and shuffle a standard 52-card deck.

  function createDeck() {
    const cards = [];

    for (const suit of SUITS) {
      for (const rank of RANKS) {
        cards.push({
          suit: suit.symbol,
          suitName: suit.name,
          color: suit.color,
          rank
        });
      }
    }

    // Fisher-Yates shuffle.

    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));

      [cards[i], cards[j]] = [
        cards[j],
        cards[i]
      ];
    }

    return cards;
  }

  function drawCard() {
    if (deck.length === 0) {
      deck = createDeck();
    }

    return deck.pop();
  }

  // Calculate hand value, including flexible Aces.

  function handValue(hand) {
    let total = 0;
    let aces = 0;

    for (const card of hand) {
      if (card.rank === "A") {
        total += 11;
        aces++;
      } else if (
        ["K", "Q", "J"].includes(card.rank)
      ) {
        total += 10;
      } else {
        total += Number(card.rank);
      }
    }

    while (total > 21 && aces > 0) {
      total -= 10;
      aces--;
    }

    return {
      total,
      soft: aces > 0,
      bust: total > 21
    };
  }

  // Natural Blackjack must be exactly two cards.

  function isBlackjack(hand) {
    return (
      hand.length === 2 &&
      handValue(hand).total === 21 &&
      hand.some(card => card.rank === "A") &&
      hand.some(card =>
        ["10", "J", "Q", "K"].includes(card.rank)
      )
    );
  }

  function setResult(message, type = "") {
    els.resultText.textContent = message;

    els.resultBanner.className =
      "result-banner" + (type ? " " + type : "");
  }

  function setStatus(message) {
    els.statusText.textContent = message;
  }

  // Create a visual playing card.

  function renderCard(card, hidden = false) {
    const node = document.createElement("div");

    node.className =
      "playing-card" +
      (card.color === "red" ? " red" : "") +
      (hidden ? " hidden" : "");

    node.setAttribute(
      "aria-label",
      hidden
        ? "Face-down card"
        : `${card.rank} of ${card.suitName}`
    );

    if (hidden) {
      const mark = document.createElement("span");

      mark.className = "card-back-mark";
      mark.textContent = "P";

      node.append(mark);

      return node;
    }

    const top = document.createElement("span");

    top.className = "card-corner";
    top.innerHTML =
      `${card.rank}<span class="card-suit">${card.suit}</span>`;

    const center = document.createElement("span");

    center.className = "card-center";
    center.textContent = card.suit;

    const bottom = document.createElement("span");

    bottom.className = "card-corner bottom";
    bottom.innerHTML =
      `${card.rank}<span class="card-suit">${card.suit}</span>`;

    node.append(top, center, bottom);

    return node;
  }

  function renderHand(container, hand, hideSecond = false) {
    container.replaceChildren();

    hand.forEach((card, index) => {
      container.append(
        renderCard(card, hideSecond && index === 1)
      );
    });
  }

  // Update the entire interface.

  function render() {
    const playerValue = handValue(player);
    const dealerValue = handValue(dealer);

    renderHand(els.playerCards, player);

    renderHand(
      els.dealerCards,
      dealer,
      !dealerRevealed && dealer.length > 1
    );

    els.playerTotal.textContent =
      player.length ? playerValue.total : "—";

    els.dealerTotal.textContent =
      !dealer.length
        ? "—"
        : (!dealerRevealed ? "?" : dealerValue.total);

    els.playerNote.textContent =
      player.length
        ? (
            playerValue.bust
              ? "Over 21 — bust."
              : playerValue.soft
                ? "Soft hand"
                : "Hard hand"
          )
        : "Place your wager to begin.";

    els.dealerNote.textContent =
      !dealer.length
        ? "Waiting for the deal…"
        : (
            !dealerRevealed
              ? "One card is face down."
              : dealerValue.bust
                ? "Dealer busts."
                : dealerValue.soft
                  ? "Soft hand"
                  : "Hard hand"
          );

    els.balance.textContent =
      data.balance.toLocaleString();

    els.shoeCount.textContent = String(deck.length);

    els.games.textContent = data.stats.games;
    els.wins.textContent = data.stats.wins;
    els.losses.textContent = data.stats.losses;
    els.pushes.textContent = data.stats.pushes;
    els.blackjacks.textContent = data.stats.blackjacks;
    els.streak.textContent = data.stats.bestStreak;

    els.roundLabel.textContent =
      `ROUND ${String(Math.max(1, roundNumber)).padStart(2, "0")}`;

    const canAct = phase === "player" && !busy;

    els.hit.disabled = !canAct;
    els.stand.disabled = !canAct;

    els.double.disabled =
      !canAct ||
      player.length !== 2 ||
      data.balance < wager;

    els.newRound.disabled =
      busy ||
      phase === "dealing" ||
      phase === "dealer";

    els.wager.disabled =
      phase === "player" ||
      phase === "dealer" ||
      phase === "dealing" ||
      data.balance < 2;

    $("wagerDown").disabled = els.wager.disabled;
    $("wagerUp").disabled = els.wager.disabled;

    $("resetBtn").disabled =
      phase === "dealing" ||
      phase === "player" ||
      phase === "dealer" ||
      busy;
  }

  function setPhase(next) {
    phase = next;
    render();
  }

  // Validate wager.

  function validatedWager() {
    const raw = Number(els.wager.value);

    if (
      !Number.isSafeInteger(raw) ||
      raw < 2 ||
      raw % 2 !== 0
    ) {
      return null;
    }

    if (raw > data.balance) {
      return null;
    }

    return raw;
  }

  function updateWagerInput(value) {
    const max = Math.floor(data.balance / 2) * 2;

    const numeric = Number(value);

    const safe = Number.isFinite(numeric)
      ? Math.floor(numeric / 2) * 2
      : 2;

    els.wager.value = String(
      Math.min(max, Math.max(2, safe))
    );
  }

  // Start a new round.

  function startRound() {
    if (
      busy ||
      phase === "dealing" ||
      phase === "dealer"
    ) {
      return;
    }

    const chosen = validatedWager();

    if (chosen === null) {
      setResult(
        data.balance <= 0
          ? "No points remaining. Reset your data to start a fresh arcade run."
          : "Enter a valid wager within your available balance.",
        "loss"
      );

      return;
    }

    // Shuffle a fresh shoe when cards are running low.

    if (deck.length < 15) {
      deck = createDeck();
    }

    wager = chosen;

    data.balance -= wager;
    data.pending = (data.pending || 0) + wager; // refunded if the game is closed mid-hand

    saveData();

    player = [];
    dealer = [];

    dealerRevealed = false;

    roundNumber++;

    setPhase("dealing");

    setStatus("DEALING CARDS");

    setResult("Cards are on the table…");

    const dealOrder = [
      () => player.push(drawCard()),
      () => dealer.push(drawCard()),
      () => player.push(drawCard()),
      () => dealer.push(drawCard())
    ];

    busy = true;

    render();

    dealOrder.forEach((deal, index) => {
      window.setTimeout(() => {
        deal();

        render();

        if (index === dealOrder.length - 1) {
          busy = false;
          beginPlayerTurn();
        }

      }, 190 * (index + 1));
    });
  }

  // Check opening Blackjack hands.

  function beginPlayerTurn() {
    const playerBJ = isBlackjack(player);
    const dealerBJ = isBlackjack(dealer);

    if (playerBJ || dealerBJ) {
      dealerRevealed = true;

      render();

      if (playerBJ && dealerBJ) {
        settle(
          "push",
          "Both you and the dealer have Blackjack. It's a push."
        );

      } else if (playerBJ) {
        settle(
          "blackjack",
          "BLACKJACK! Natural 21 pays 3:2."
        );

      } else {
        settle(
          "loss",
          "Dealer has Blackjack. Better luck next round."
        );
      }

      return;
    }

    setPhase("player");

    setStatus("YOUR MOVE");

    setResult("Choose Hit, Stand, or Double Down.");
  }

  // Hit: draw one card.

  function hit() {
    if (phase !== "player" || busy) return;

    busy = true;

    render();

    player.push(drawCard());

    render();

    const value = handValue(player);

    window.setTimeout(() => {
      busy = false;

      if (value.bust) {
        dealerRevealed = true;

        settle(
          "loss",
          `Bust! Your hand is ${value.total}.`
        );

      } else {
        setResult(
          value.total === 21
            ? "21! You can stand or take another card."
            : `You have ${value.total}. What's your move?`
        );

        render();
      }

    }, 280);
  }

  // Stand: end player's turn.

  function stand() {
    if (phase !== "player" || busy) return;

    dealerTurn();
  }

  // Double Down: double wager and draw exactly one card.

  function doubleDown() {
    if (
      phase !== "player" ||
      busy ||
      player.length !== 2 ||
      data.balance < wager
    ) {
      return;
    }

    data.balance -= wager;
    data.pending = (data.pending || 0) + wager; // refunded if the game is closed mid-hand

    wager *= 2;

    saveData();

    busy = true;

    render();

    player.push(drawCard());

    render();

    window.setTimeout(() => {
      busy = false;

      if (handValue(player).bust) {
        dealerRevealed = true;

        settle(
          "loss",
          `Double Down bust — your hand is ${handValue(player).total}.`
        );

      } else {
        dealerTurn();
      }

    }, 300);
  }

  // Dealer draws until reaching 17 or higher.

  function dealerTurn() {
    if (phase !== "player" || busy) return;

    busy = true;

    dealerRevealed = true;

    setPhase("dealer");

    setStatus("DEALER'S TURN");

    setResult("Dealer reveals the hole card…");

    render();

    const drawNext = () => {
      if (handValue(dealer).total < 17) {
        dealer.push(drawCard());

        render();

        window.setTimeout(drawNext, 430);

      } else {
        busy = false;

        finishComparison();
      }
    };

    window.setTimeout(drawNext, 500);
  }

  // Compare final hands.

  function finishComparison() {
    const p = handValue(player).total;
    const d = handValue(dealer).total;

    if (d > 21) {
      settle("win", `Dealer busts with ${d}. You win!`);

    } else if (p > d) {
      settle("win", `You win ${p} to ${d}!`);

    } else if (p < d) {
      settle("loss", `Dealer wins ${d} to ${p}.`);

    } else {
      settle("push", `Push — both hands finish on ${p}.`);
    }
  }

  // Calculate and award virtual points.

  function settle(outcome, message) {
    data.pending = 0;
    setTimeout(() => { window.px?.score(data.stats.bestStreak);
      if (data.balance === 1) { data.balance = 2; saveData(); els.balance.textContent = '2'; }
      const max = data.balance - data.balance % 2;
      if (max >= 2 && Number(els.wager.value) > max) els.wager.value = String(max);
    }, 0);
    busy = false;

    dealerRevealed = true;

    phase = "settled";

    data.stats.games++;

    if (outcome === "win") {
      data.stats.wins++;

      data.stats.currentStreak++;

      data.stats.bestStreak = Math.max(
        data.stats.bestStreak,
        data.stats.currentStreak
      );

      // Return original wager + 1:1 winnings.

      data.balance += wager * 2;

    } else if (outcome === "blackjack") {
      data.stats.wins++;

      data.stats.blackjacks++;

      data.stats.currentStreak++;

      data.stats.bestStreak = Math.max(
        data.stats.bestStreak,
        data.stats.currentStreak
      );

      // Return original wager + 3:2 Blackjack profit.

      data.balance += wager * 2.5;

    } else if (outcome === "push") {
      data.stats.pushes++;

      data.stats.currentStreak = 0;

      // Return original wager.

      data.balance += wager;

    } else {
      data.stats.losses++;

      data.stats.currentStreak = 0;
    }

    data.balance = Math.max(
      0,
      Math.floor(data.balance)
    );

    saveData();

    setStatus(
      outcome === "win" || outcome === "blackjack"
        ? "YOU WON"
        : outcome === "push"
          ? "PUSH"
          : "ROUND OVER"
    );

    setResult(
      message,
      outcome === "blackjack" ? "win" : outcome
    );

    render();
  }

  // Reset balance and statistics.

  function resetData() {
    data = defaultData();

    saveData();

    player = [];
    dealer = [];

    wager = 0;
    roundNumber = 0;

    deck = createDeck();

    dealerRevealed = false;

    phase = "idle";

    els.wager.value = "100";

    setStatus("READY TO PLAY");

    setResult("Your arcade stats have been reset.");

    render();
  }

  // Event listeners.

  els.newRound.addEventListener(
    "click",
    startRound
  );

  els.hit.addEventListener(
    "click",
    hit
  );

  els.stand.addEventListener(
    "click",
    stand
  );

  els.double.addEventListener(
    "click",
    doubleDown
  );

  $("wagerDown").addEventListener("click", () => {
    updateWagerInput(
      Number(els.wager.value) - 10
    );
  });

  $("wagerUp").addEventListener("click", () => {
    updateWagerInput(
      Number(els.wager.value) + 10
    );
  });

  els.wager.addEventListener("change", () => {
    if (
      !Number.isSafeInteger(Number(els.wager.value)) ||
      Number(els.wager.value) < 2 ||
      Number(els.wager.value) % 2 !== 0 ||
      Number(els.wager.value) > data.balance
    ) {
      updateWagerInput(els.wager.value);
    }
  });

  $("rulesBtn").addEventListener("click", () => {
    els.rulesDialog.showModal();
  });

  $("resetBtn").addEventListener("click", () => {
    els.resetDialog.showModal();
  });

  document.querySelectorAll("[data-close]").forEach(button => {
    button.addEventListener("click", () => {
      $(button.dataset.close).close();
    });
  });

  $("confirmResetBtn").addEventListener("click", () => {
    els.resetDialog.close();

    resetData();
  });

  // Initialize the game.

  deck = createDeck();

  render();

  setResult("Set your wager, then deal the cards.");

addEventListener('load', () => { const m = data.balance - data.balance % 2; if (m >= 2 && Number(els.wager.value) > m) els.wager.value = String(m); });
window.px?.score(data.stats.bestStreak);
})();