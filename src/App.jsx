import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { lazy, Suspense, useState } from 'react';
import { 
  useUser, 
  useReviews, 
  useRatings, 
  useLikes, 
  usePlaylist, 
  useGameStatus, 
  useTopGames,
  useFriends,
  useNotifications
} from './store/useStore';
// Route styles share global selectors. Keep their original cascade for direct links.
import './components/NotificationsMenu.css';
import './components/Navbar.css';
import './components/GameCard.css';
import './components/StarRating.css';
import './pages/Home.css';
import './pages/Discover.css';
import './components/ReviewModal.css';
import './pages/GameDetail.css';
import './components/TopFiveShowcase.css';
import './pages/Profile.css';
import './pages/Settings.css';
import './pages/Onboarding.css';
import './pages/Friends.css';
import './pages/UserProfile.css';
import './components/AuthPrompt.css';
import { canViewMatureContent } from './utils/age';
import {SharedListPage} from './components/GameLists';
import {saveArchiveBatch} from './api/db';
import ListsPage from './pages/Lists';
import Navbar from './components/Navbar';
import Home from './pages/Home';
import './catalog-layout.css';
import AuthPrompt from './components/AuthPrompt';

const Discover=lazy(()=>import('./pages/Discover'));
const GameDetail=lazy(()=>import('./pages/GameDetail'));
const Profile=lazy(()=>import('./pages/Profile'));
const SettingsPage=lazy(()=>import('./pages/Settings'));
const Onboarding=lazy(()=>import('./pages/Onboarding'));
const Friends=lazy(()=>import('./pages/Friends'));
const UserProfile=lazy(()=>import('./pages/UserProfile'));

function OnboardingRoute({isLoggedIn,onComplete}) {
  const {state}=useLocation();
  const returnTo=/^\/lists\/[^/?#]+\/[^/?#]+$/.test(state?.sharedList) ? state.sharedList : '/';
  return isLoggedIn ? <Navigate to={returnTo} replace/> : <Onboarding onComplete={onComplete} returnTo={returnTo}/>;
}

export default function App() {
  const { user, saveUser, isLoggedIn, loadingAuth } = useUser();
  const { reviews, addReview:writeReview, removeReview, getReview, getAllReviews } = useReviews(user);
  const { ratings, setRating:writeRating, removeRating, getRating, getAverageRating } = useRatings(user);
  const { likes, toggleLike, isLiked } = useLikes(user);
  const { playlist, addToPlaylist, removeFromPlaylist, isInPlaylist, getPlaylistItems } = usePlaylist(user);
  const { statuses, setGameStatus, removeGameStatus, getGameStatus, getGamesByStatus, getStats } = useGameStatus(user);
  const { topGames, setTopGame, removeTopGame } = useTopGames(user);
  const { following, followers, followingCount, followersCount, toggleFollow, isFollowing } = useFriends(user);
  const { notifications, unreadCount, markRead, markAllRead, clearAll } = useNotifications(user);

  function saveRatedGame(id,rating,name,image,review) {
    return saveArchiveBatch(batch => {
      if (review) writeReview(id,review,batch);
      writeRating(id,rating,name,image,batch);
      setGameStatus(id,'played',name,image,batch);
    });
  }

  const addReview = (id,review) => saveRatedGame(id,review.rating,review.gameName,review.gameImage,review);
  const setRating = (id,rating,name,image) => rating
    ? saveRatedGame(id,rating,name,image)
    : removeRating(id);

  if (loadingAuth) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
        <p>Loading...</p>
      </div>
    );
  }

  return (
    <BrowserRouter>
      {/* Show navbar on all pages except onboarding */}
      <Suspense fallback={<div className="skeleton" role="status" aria-label="Loading page" style={{minHeight:160}} />}><Routes>
        <Route
          path="/onboarding"
          element={
            <OnboardingRoute isLoggedIn={isLoggedIn} onComplete={saveUser}/>
          }
        />
        <Route
          path="*"
          element={
            <AppLayout key={String(canViewMatureContent(user))}
              user={user}
              saveUser={saveUser}
              isLoggedIn={isLoggedIn}
              reviews={reviews}
              addReview={addReview}
              removeReview={removeReview}
              getReview={getReview}
              getAllReviews={getAllReviews}
              ratings={ratings}
              setRating={setRating}
              removeRating={removeRating}
              getRating={getRating}
              getAverageRating={getAverageRating}
              likes={likes}
              toggleLike={toggleLike}
              isLiked={isLiked}
              playlist={playlist}
              addToPlaylist={addToPlaylist}
              removeFromPlaylist={removeFromPlaylist}
              isInPlaylist={isInPlaylist}
              getPlaylistItems={getPlaylistItems}
              statuses={statuses}
              setGameStatus={setGameStatus}
              removeGameStatus={removeGameStatus}
              getGameStatus={getGameStatus}
              getGamesByStatus={getGamesByStatus}
              getStats={getStats}
              topGames={topGames}
              setTopGame={setTopGame}
              removeTopGame={removeTopGame}
              following={following}
              followers={followers}
              followingCount={followingCount}
              followersCount={followersCount}
              toggleFollow={toggleFollow}
              isFollowing={isFollowing}
              notifications={notifications}
              unreadCount={unreadCount}
              markRead={markRead}
              markAllRead={markAllRead}
              clearAll={clearAll}
            />
          }
        />
      </Routes></Suspense>
    </BrowserRouter>
  );
}

function AppLayout(props) {
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);

  const onRequireAuth = () => {
    if (props.user) return true;
    setShowAuthPrompt(true);
    return false;
  };

  const guarded = (action) => (...args) => {
    if (onRequireAuth()) action(...args);
  };

  return (
    <>
      <Navbar 
        user={props.user} 
        notifications={props.notifications}
        unreadCount={props.unreadCount}
        onMarkRead={props.markRead}
        onMarkAllRead={props.markAllRead}
        onClearAll={props.clearAll}
        onFollowBack={props.toggleFollow}
        isFollowing={props.isFollowing}
      />
      <Suspense fallback={<div className="skeleton" role="status" aria-label="Loading page" style={{minHeight:160}} />}><Routes>
        <Route
          path="/"
          element={
            <Home
              user={props.user}
              likes={props.likes}
              toggleLike={guarded(props.toggleLike)}
              isLiked={props.isLiked}
              ratings={props.ratings}
              getRating={props.getRating}
              setRating={guarded(props.setRating)}
              statuses={props.statuses}
              setGameStatus={guarded(props.setGameStatus)}
              getGameStatus={props.getGameStatus}
              playlist={props.playlist}
              addToPlaylist={guarded(props.addToPlaylist)}
              removeFromPlaylist={guarded(props.removeFromPlaylist)}
              isInPlaylist={props.isInPlaylist}
              reviews={props.reviews}
              getAllReviews={props.getAllReviews}
              getStats={props.getStats}
              onRequireAuth={onRequireAuth}
            />
          }
        />
        <Route
          path="/lists"
          element={<ListsPage statuses={props.statuses} likes={props.likes} playlist={props.playlist} reviews={props.reviews} user={props.user} onRequireAuth={onRequireAuth} />}
        />
        <Route path="/lists/:uid/:listId" element={<SharedListPage user={props.user}/>}/>
        <Route path="/list" element={<Navigate to="/lists" replace />} />
        <Route
          path="/discover"
          element={
            <Discover
              getGameStatus={props.getGameStatus}
              isInPlaylist={props.isInPlaylist}
              onPlaylistToggle={guarded((id,game)=>{
                if (props.isInPlaylist(id)) props.removeFromPlaylist(id);
                else props.addToPlaylist(id,{gameName:game.name,gameImage:game.background_image || null});
              })}
              onStatusChange={guarded((id,status,game)=>{
                props.setGameStatus(id,status,game.name,game.background_image || null);
              })}
              user={props.user}
              toggleLike={guarded(props.toggleLike)}
              isLiked={props.isLiked}
              getRating={props.getRating}
            />
          }
        />
        <Route
          path="/friends"
          element={
            <Friends
              user={props.user}
              following={props.following}
              followers={props.followers}
              toggleFollow={guarded(props.toggleFollow)}
              isFollowing={props.isFollowing}
              onRequireAuth={onRequireAuth}
            />
          }
        />
        <Route
          path="/user/:uid"
          element={
            <UserProfile
              currentUser={props.user}
              isFollowing={props.isFollowing}
              toggleFollow={guarded(props.toggleFollow)}
              isInPlaylist={props.isInPlaylist}
              addToPlaylist={guarded(props.addToPlaylist)}
              onRequireAuth={onRequireAuth}
            />
          }
        />
        <Route
          path="/profile/:uid"
          element={
            <UserProfile
              currentUser={props.user}
              isFollowing={props.isFollowing}
              toggleFollow={guarded(props.toggleFollow)}
              isInPlaylist={props.isInPlaylist}
              addToPlaylist={guarded(props.addToPlaylist)}
              onRequireAuth={onRequireAuth}
            />
          }
        />
        <Route
          path="/game/:id"
          element={
            <GameDetail
              user={props.user}
              getRating={props.getRating}
              setRating={guarded(props.setRating)}
              isLiked={props.isLiked}
              toggleLike={guarded(props.toggleLike)}
              getReview={props.getReview}
              addReview={guarded(props.addReview)}
              isInPlaylist={props.isInPlaylist}
              addToPlaylist={guarded(props.addToPlaylist)}
              removeFromPlaylist={guarded(props.removeFromPlaylist)}
              getGameStatus={props.getGameStatus}
              setGameStatus={guarded(props.setGameStatus)}
              onRequireAuth={onRequireAuth}
            />
          }
        />
        <Route
          path="/profile"
          element={
            <Profile
              user={props.user}
              reviews={props.reviews}
              getAllReviews={props.getAllReviews}
              ratings={props.ratings}
              getAverageRating={props.getAverageRating}
              likes={props.likes}
              playlist={props.playlist}
              getPlaylistItems={props.getPlaylistItems}
              statuses={props.statuses}
              getStats={props.getStats}
              getGamesByStatus={props.getGamesByStatus}
              topGames={props.topGames}
              setTopGame={props.setTopGame}
              removeTopGame={props.removeTopGame}
              followingCount={props.followingCount}
              followersCount={props.followersCount}
            />
          }
        />
        <Route
          path="/settings"
          element={<SettingsPage user={props.user} saveUser={props.saveUser} />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes></Suspense>
      <footer className="catalog-credits">Game data and artwork
        <a href="https://www.igdb.com/">IGDB</a>
        <a href="https://rawg.io/">RAWG</a>
        <a href="https://www.steamgriddb.com/">SteamGridDB</a>
      </footer>
      {showAuthPrompt && <AuthPrompt onClose={() => setShowAuthPrompt(false)} />}
    </>
  );
}
