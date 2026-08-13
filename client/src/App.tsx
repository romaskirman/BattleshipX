import { Switch, Route, Router } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PlayerProvider } from "@/context/PlayerContext";
import { ThemeProvider } from "@/context/ThemeContext";
import NotFound from "@/pages/not-found";
import Home from "@/pages/Home";
import Lobby from "@/pages/Lobby";
import CreateGame from "@/pages/CreateGame";
import JoinPage from "@/pages/JoinPage";
import GamePage from "@/pages/GamePage";
import Leaderboard from "@/pages/Leaderboard";

function AppRouter() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/lobby" component={Lobby} />
      <Route path="/create" component={CreateGame} />
      <Route path="/join/:code" component={JoinPage} />
      <Route path="/game/:code" component={GamePage} />
      <Route path="/leaderboard" component={Leaderboard} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <PlayerProvider>
          <TooltipProvider>
            <Toaster />
            <Router hook={useHashLocation}>
              <AppRouter />
            </Router>
          </TooltipProvider>
        </PlayerProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
