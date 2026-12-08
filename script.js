// ================= SETTINGS =================
// Get a free key from https://www.themoviedb.org/settings/api and paste it below
const API_KEY = "a78825e85edb15c3ae8908b46ca42afd";
const IMG_URL = "https://image.tmdb.org/t/p/w342";
const NO_POSTER =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' width='342' height='513'>" +
    "<rect width='100%' height='100%' fill='#2a2e42'/>" +
    "<text x='50%' y='50%' fill='#a9a79f' font-family='Arial' font-size='22' text-anchor='middle'>No poster</text></svg>"
  );

// ================= ELEMENTS =================
const searchForm = document.getElementById("searchForm");
const movieName = document.getElementById("movieName");
const searchMessage = document.getElementById("searchMessage");
const resultsBox = document.getElementById("results");

const watchedBox = document.getElementById("watchedList");
const watchedEmpty = document.getElementById("watchedEmpty");
const watchedSummary = document.getElementById("watchedSummary");
const sortWatched = document.getElementById("sortWatched");

const watchlistBox = document.getElementById("watchlistList");
const watchlistEmpty = document.getElementById("watchlistEmpty");

const modal = document.getElementById("ratingModal");
const ratingForm = document.getElementById("ratingForm");
const modalTitle = document.getElementById("modalTitle");
const ratingSelect = document.getElementById("ratingSelect");
const reviewText = document.getElementById("reviewText");
const errorBox = document.getElementById("errorBox");
const cancelBtn = document.getElementById("cancelBtn");

// ================= DATA (saved in localStorage) =================
function loadList(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || [];
  } catch (e) {
    return [];
  }
}

let watched = loadList("watched");
let watchlist = loadList("watchlist");
let currentMovie = null; // movie being rated in the pop-up

function saveAll() {
  localStorage.setItem("watched", JSON.stringify(watched));
  localStorage.setItem("watchlist", JSON.stringify(watchlist));
}

// ================= SEARCH (TMDB API) =================
searchForm.addEventListener("submit", function (e) {
  e.preventDefault();
  const name = movieName.value.trim();

  if (name === "") {
    searchMessage.textContent = "Please type a movie name.";
    return;
  }
  searchMovies(name);
});

async function searchMovies(name) {
  searchMessage.textContent = "Searching...";
  resultsBox.innerHTML = "";

  try {
    const url = "https://api.themoviedb.org/3/search/movie?api_key=" + API_KEY +
                "&query=" + encodeURIComponent(name);
    const res = await fetch(url);
    if (!res.ok) throw new Error("Request failed");
    const data = await res.json();
    showMovies(data.results);
  } catch (err) {
    searchMessage.textContent = "Could not load movies. Check your API key and internet connection.";
  }
}

function showMovies(list) {
  resultsBox.innerHTML = "";

  if (!list || list.length === 0) {
    searchMessage.textContent = "No movies found. Try another name.";
    return;
  }

  searchMessage.textContent = "Found " + list.length + " movies.";

  list.forEach(function (m) {
    const movie = {
      id: m.id,
      title: m.title,
      year: m.release_date ? m.release_date.slice(0, 4) : "N/A",
      poster: m.poster_path ? IMG_URL + m.poster_path : ""
    };
    resultsBox.appendChild(createCard(movie, "result"));
  });
}

// ================= CARD BUILDER =================
function starsText(rating) {
  let text = "★".repeat(Math.floor(rating));
  if (rating % 1 !== 0) text += "½";
  return text + " (" + rating + ")";
}

function makeButton(label, extraClass, onClick) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "btn btn-small " + extraClass;
  b.textContent = label;
  b.addEventListener("click", onClick);
  return b;
}

// type: "result" | "watched" | "watchlist"
function createCard(movie, type) {
  const card = document.createElement("article");
  card.className = "movie-card";

  const img = document.createElement("img");
  img.src = movie.poster || NO_POSTER;
  img.alt = movie.title + " poster";
  img.addEventListener("error", function () { img.src = NO_POSTER; });

  const info = document.createElement("div");
  info.className = "movie-info";

  const title = document.createElement("h3");
  title.textContent = movie.title;

  const year = document.createElement("span");
  year.className = "year";
  year.textContent = movie.year;

  info.appendChild(title);
  info.appendChild(year);

  if (type === "watched") {
    const stars = document.createElement("span");
    stars.className = "stars";
    stars.textContent = starsText(movie.rating);
    info.appendChild(stars);

    if (movie.review) {
      const review = document.createElement("p");
      review.className = "review";
      review.textContent = movie.review;
      info.appendChild(review);
    }
  }

  const buttons = document.createElement("div");
  buttons.className = "card-buttons";

  if (type === "result") {
    buttons.appendChild(makeButton("Mark as Watched", "btn-green", function () { openModal(movie); }));
    buttons.appendChild(makeButton("Add to Watchlist", "", function () { addToWatchlist(movie); }));
  } else if (type === "watched") {
    buttons.appendChild(makeButton("Delete", "btn-red", function () { deleteWatched(movie.id); }));
  } else {
    buttons.appendChild(makeButton("Watched", "btn-green", function () { openModal(movie); }));
    buttons.appendChild(makeButton("Delete", "btn-red", function () { deleteWatchlist(movie.id); }));
  }

  info.appendChild(buttons);
  card.appendChild(img);
  card.appendChild(info);
  return card;
}

// ================= RATING POP-UP =================
function openModal(movie) {
  currentMovie = movie;
  modalTitle.textContent = "Rate: " + movie.title;
  ratingSelect.value = "0";
  reviewText.value = "";
  errorBox.textContent = "";
  modal.hidden = false;
}

function closeModal() {
  modal.hidden = true;
  currentMovie = null;
}

cancelBtn.addEventListener("click", closeModal);

modal.addEventListener("click", function (e) {
  if (e.target === modal) closeModal(); // click on dark background
});

document.addEventListener("keydown", function (e) {
  if (e.key === "Escape" && !modal.hidden) closeModal();
});

ratingForm.addEventListener("submit", function (e) {
  e.preventDefault();
  const rating = parseFloat(ratingSelect.value);
  saveWatched(currentMovie, rating, reviewText.value.trim());
});

// ================= WATCHED LIST =================
function saveWatched(movie, rating, review) {
  if (rating === 0) {
    errorBox.textContent = "Please select a star rating.";
    return;
  }

  // remove old entry if the movie was already rated, then add the new one
  watched = watched.filter(function (m) { return m.id !== movie.id; });
  watched.push({
    id: movie.id,
    title: movie.title,
    year: movie.year,
    poster: movie.poster,
    rating: rating,
    review: review,
    added: Date.now()
  });

  // a watched movie should not stay in the watchlist
  watchlist = watchlist.filter(function (m) { return m.id !== movie.id; });

  saveAll();
  closeModal();
  showWatched();
  showWatchlist();
}

function deleteWatched(id) {
  watched = watched.filter(function (m) { return m.id !== id; });
  saveAll();
  showWatched();
}

function sortedWatched() {
  const list = watched.slice();
  const mode = sortWatched.value;

  if (mode === "high") list.sort(function (a, b) { return b.rating - a.rating; });
  else if (mode === "low") list.sort(function (a, b) { return a.rating - b.rating; });
  else if (mode === "title") list.sort(function (a, b) { return a.title.localeCompare(b.title); });
  else list.sort(function (a, b) { return b.added - a.added; });

  return list;
}

function showWatched() {
  watchedBox.innerHTML = "";

  sortedWatched().forEach(function (m) {
    watchedBox.appendChild(createCard(m, "watched"));
  });

  watchedEmpty.hidden = watched.length > 0;

  // statistics: total and average rating
  let sum = 0;
  watched.forEach(function (m) { sum += m.rating; });
  const avg = watched.length ? (sum / watched.length).toFixed(1) : 0;
  watchedSummary.textContent = "Total watched: " + watched.length + " | Average rating: " + avg;
}

sortWatched.addEventListener("change", showWatched);

// ================= WATCHLIST =================
function addToWatchlist(movie) {
  const inWatched = watched.some(function (m) { return m.id === movie.id; });
  const inWatchlist = watchlist.some(function (m) { return m.id === movie.id; });

  if (inWatched) {
    searchMessage.textContent = movie.title + " is already in your Already Watched list.";
    return;
  }
  if (inWatchlist) {
    searchMessage.textContent = movie.title + " is already in your Watchlist.";
    return;
  }

  watchlist.push(movie);
  saveAll();
  showWatchlist();
  searchMessage.textContent = movie.title + " added to your Watchlist.";
}

function deleteWatchlist(id) {
  watchlist = watchlist.filter(function (m) { return m.id !== id; });
  saveAll();
  showWatchlist();
}

function showWatchlist() {
  watchlistBox.innerHTML = "";

  watchlist.forEach(function (m) {
    watchlistBox.appendChild(createCard(m, "watchlist"));
  });

  watchlistEmpty.hidden = watchlist.length > 0;
}

// ================= START =================
showWatched();
showWatchlist();
