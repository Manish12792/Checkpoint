# Checkpoint: Product Functionality Summary

## Product Purpose

Checkpoint is a personal video game discovery and gaming-journal application. Users can discover games, inspect detailed game information, track their playing status, save games to a personal playlist, like games, rate games, and write reviews.

The application uses RAWG for game catalog data and Firebase Authentication plus Firestore for user accounts and cloud-saved personal data.

## User Accounts

### Sign Up

- Create an account with email, password, username, and date of birth.
- Username requirements:
  - 3 to 20 characters.
  - Letters, numbers, and underscores only.
- Password must contain at least 6 characters.
- Date of birth is used to calculate the user's age.
- Users who are 18 or older can enable mature-content visibility.
- Users can choose a generated avatar color or upload a custom profile picture.
- Uploaded profile pictures must be images smaller than 2 MB.
- A profile picture can also be supplied through a direct image URL.
- Users can choose whether the login session should be remembered.

### Log In and Log Out

- Log in with email and password.
- Remember-me behavior supports persistent browser sessions or session-only browser sessions.
- Firebase Authentication restores the active session when the application loads.
- Log out from the account settings.
- Unauthenticated users can still browse game information and maintain guest-local activity data.

## Game Discovery

### Home Content

The home experience retrieves and displays current game collections from RAWG:

- Trending games.
- Top-rated games.
- New releases.
- Available game genres.

Users can open a genre to see matching games or open a collection in the broader discovery view.

### Search

- Search games by title through the RAWG catalog.
- Global search provides quick matching results while the user types after at least two characters.
- Search results can open a specific game detail record.
- Users can open a full discovery result set for the current search query.
- Discovery search prioritizes exact title matches, then titles beginning with the query, then titles containing the query, followed by shorter close matches.

### Filters

Discovery supports combining the following filters:

- Genre.
- Platform or feature.
- Release-year range.
- Sort order.
- Text search query.

Supported platform and feature filters include:

- PC / Windows.
- PlayStation 5 / PlayStation 4.
- Xbox Series / Xbox One.
- Nintendo Switch.
- Full controller support.
- Partial controller support.
- Single-player games.
- Multiplayer and online games.
- Co-op games.
- Open-world games.
- Atmospheric and immersive games.

Supported sort orders include popularity/trending, highest or lowest rating, newest or oldest release, title ascending or descending, and highest Metacritic score.

### Pagination

- Discovery initially requests up to 40 games.
- Additional result pages can be loaded when RAWG reports more results.
- Mature games are filtered according to the current user's age and content preference.

## Game Details

Each game detail record can include:

- Title.
- Description.
- Release date.
- Average playtime.
- Metacritic score.
- Genres.
- Supported platforms.
- Screenshots.
- Related games in the same series.
- Development team information.
- Store links and purchasing information.
- RAWG-provided cover and background images.

Users can:

- Open genre links to discover related games.
- Browse screenshots.
- Expand or collapse long descriptions.
- Like or unlike the game.
- Add or remove the game from their playlist.
- Mark the game as Playing.
- Mark the game as Played.
- Mark the game as Want to Play.
- Remove an active playing-status or played-status selection.
- Rate the game from 0.5 stars to 5 stars in half-star increments.
- Write or update one review for the game.

## Personal Game Tracking

### Likes

- A user can like or unlike any game.
- Each like stores the game's ID, name, image, and the time it was liked.
- Liked games appear in the user's profile and activity history.

### Playlist

- A user can add a game to a personal playlist.
- Playlist entries store game ID, name, image, genres, platforms, and the time added.
- Users can remove games from the playlist.
- Selecting Want to Play also adds the game to the playlist.
- Removing the Want to Play state removes its associated playlist entry.
- Playlist items are ordered by most recently added.

### Playing Status

Each game can have one stored status:

- Playing.
- Played.
- Want to Play.

Status records store the game ID, name, image, selected status, and last update time. Profile statistics count Playing, Played, Want to Play, and total tracked games.

### Ratings

- Users can assign one rating per game.
- Ratings range from 0.5 to 5 stars in 0.5-star increments.
- A review submission automatically saves or updates the corresponding game rating.
- The profile calculates the user's average rating and rating distribution.

### Reviews

- Users can create one review per game.
- A review requires a rating.
- Review text is optional.
- Reviews can be edited by submitting the review again.
- Reviews can be marked as containing spoilers.
- Each review stores the game ID, game name, game image, rating, text, spoiler flag, unique review ID, and creation time.
- Reviews are shown in reverse chronological order.

## User Profile

The profile contains:

- Username.
- Account creation date.
- Calculated age when a birth date is available.
- Mature-content preference state.
- Avatar or uploaded profile picture.
- Counts for Played games, Playing games, Reviews, Liked games, and Ratings.
- Average rating and rating distribution.
- Currently Playing games.
- Completed/Played games.
- Personal playlist.
- Liked games.
- Written reviews.
- A chronological activity feed.

The activity feed can record:

- Reviews.
- Ratings.
- Likes.
- Playlist additions.
- Started Playing actions.
- Completed/Played actions.

Achievements are not implemented yet. The current product indicates that Steam or Epic Games account linking would be required for future achievement data.

## Profile Settings

Authenticated users can update:

- Username.
- Date of birth.
- Mature-content visibility preference, when age is 18 or older.
- Avatar color.
- Custom profile picture upload.
- Custom profile picture URL.

Users can remove their custom profile picture and return to an avatar generated from their username and selected avatar color.

## Mature-Content Rules

- Game results are filtered based on the current user's age and mature-content preference.
- Mature content is available only to authenticated users whose stored date of birth indicates they are at least 18 years old and who have enabled mature-content visibility.
- Users who are not eligible cannot view restricted game detail pages.
- Restricted detail pages provide a path to log in, create an account, or update age/settings.

## Data Persistence

- Guest activity is stored in browser `localStorage`.
- Authenticated activity is stored in both browser `localStorage` and Firestore.
- User-specific data is separated by Firebase user ID.
- The application loads cloud data for authenticated users when their session is restored.
- The following personal collections are persisted:
  - Reviews.
  - Ratings.
  - Likes.
  - Playlist entries.
  - Game statuses.
- User profile data is stored in the Firestore `users` collection.

## Main Application Areas

- Home: curated game collections and genre discovery.
- Discover: search, filtering, sorting, and pagination.
- Game detail: metadata, related content, screenshots, stores, and personal actions.
- Profile: personal statistics, library data, reviews, ratings, likes, playlist, and activity.
- Settings: account profile and content-preference management.
- Onboarding: registration and login.

## External Integrations

- RAWG API supplies game catalog, search, genre, platform, screenshot, series, development-team, and store data.
- Firebase Authentication manages email/password accounts and sessions.
- Firebase Firestore stores user profiles and authenticated user activity.

## Current Scope Boundaries

- There is no implemented social system for following users, comments, messaging, or shared libraries.
- There is no implemented Steam or Epic account connection.
- Achievements are not currently available.
- There are no game-play features, downloads, launchers, or purchase transactions inside Checkpoint.
- The app records personal ratings and reviews; it does not currently expose a community-wide rating aggregation system.