import React, { useState, useEffect, useMemo } from 'react';
import {
  Trophy,
  Flame,
  Radio,
  Clock,
  RefreshCw,
  Award,
  Shield,
  X,
  Play,
  Tv,
  Search,
} from 'lucide-react';
import {
  LiveMatch,
  StandingRow,
  TopScorer,
  POPULAR_LEAGUES,
  getLiveMatches,
  getAllMatches,
  getLiveMatchStreams,
  getLeagueStandings,
  getTopScorers,
  getFixtureDetails,
  TVChannel,
  getSportsChannels,
  DEFAULT_CHANNEL_1,
} from '../api/football';
import { LiveStreamPlayer } from './LiveStreamPlayer';

const SEASONS = [2026, 2025, 2024];

export const FootballView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'matches' | 'standings' | 'scorers' | 'channels'>('matches');
  const [matchFilter, setMatchFilter] = useState<'all' | 'live' | 'upcoming'>('all');
  const [matchSearch, setMatchSearch] = useState('');

  const [matches, setMatches] = useState<LiveMatch[]>([]);
  const [matchesLoading, setMatchesLoading] = useState(true);

  // Channels State
  const [channels, setChannels] = useState<TVChannel[]>([DEFAULT_CHANNEL_1]);
  const [selectedChannel, setSelectedChannel] = useState<TVChannel | null>(DEFAULT_CHANNEL_1);

  // Standings State
  const [selectedLeague, setSelectedLeague] = useState(POPULAR_LEAGUES[0]);
  const [selectedSeason, setSelectedSeason] = useState<number>(POPULAR_LEAGUES[0].season);
  const [standings, setStandings] = useState<StandingRow[]>([]);
  const [standingsLoading, setStandingsLoading] = useState(false);

  // Top Scorers State
  const [topScorers, setTopScorers] = useState<TopScorer[]>([]);
  const [scorersLoading, setScorersLoading] = useState(false);

  // Fixture / Stream Modal
  const [selectedMatch, setSelectedMatch] = useState<LiveMatch | null>(null);
  const [fixtureData, setFixtureData] = useState<any>(null);
  const [fixtureLoading, setFixtureLoading] = useState(false);

  // Fetch live matches, today's schedule, and live streams
  const fetchMatches = async () => {
    setMatchesLoading(true);
    try {
      const [liveList, allList, streamList] = await Promise.all([
        getLiveMatches(),
        getAllMatches(),
        getLiveMatchStreams().catch(() => [] as LiveMatch[]),
      ]);

      const streamMap = new Map<number, any>();
      streamList.forEach((sm) => {
        if (sm.streams && sm.streams.length > 0) {
          if (sm.fixture) streamMap.set(sm.fixture, sm.streams);
          if (sm.id) streamMap.set(sm.id, sm.streams);
        }
      });

      const mergedMap = new Map<string, LiveMatch>();
      const addMatch = (m: LiveMatch) => {
        const key = String(m.fixture || m.id || `${m.home?.name}-${m.away?.name}`);
        const existing = mergedMap.get(key);
        const foundStreams =
          streamMap.get(m.fixture) ||
          streamMap.get(m.id) ||
          streamList.find(
            (sm) =>
              sm.home?.name?.toLowerCase() === m.home?.name?.toLowerCase() &&
              sm.away?.name?.toLowerCase() === m.away?.name?.toLowerCase()
          )?.streams;

        mergedMap.set(key, {
          ...existing,
          ...m,
          live: Boolean(m.live || existing?.live),
          streams: foundStreams || m.streams || existing?.streams,
        });
      };

      allList.forEach(addMatch);
      liveList.forEach(addMatch);
      streamList.forEach(addMatch);

      const combined = Array.from(mergedMap.values()).sort((a, b) => {
        if (a.live !== b.live) return a.live ? -1 : 1;
        if (a.hot !== b.hot) return a.hot ? -1 : 1;
        return new Date(a.kickoff || 0).getTime() - new Date(b.kickoff || 0).getTime();
      });

      setMatches(combined);
    } catch {
      // keep existing state cleanly
    } finally {
      setMatchesLoading(false);
    }
  };

  useEffect(() => {
    fetchMatches();
    const interval = setInterval(fetchMatches, 30000);
    return () => clearInterval(interval);
  }, []);

  // Load Channels
  useEffect(() => {
    let isCurrent = true;
    getSportsChannels()
      .then((list) => {
        if (isCurrent && list.length > 0) {
          setChannels(list);
          setSelectedChannel(list[0]);
        }
      })
      .catch(() => {});
    return () => {
      isCurrent = false;
    };
  }, []);

  // Load Standings
  useEffect(() => {
    let isCurrent = true;
    async function loadStandings() {
      setStandingsLoading(true);
      try {
        const rows = await getLeagueStandings(selectedLeague.id, selectedSeason);
        if (isCurrent) setStandings(rows);
      } catch {
        if (isCurrent) setStandings([]);
      } finally {
        if (isCurrent) setStandingsLoading(false);
      }
    }

    if (activeTab === 'standings') {
      loadStandings();
    }

    return () => {
      isCurrent = false;
    };
  }, [selectedLeague, selectedSeason, activeTab]);

  // Load Top Scorers
  useEffect(() => {
    let isCurrent = true;
    async function loadScorers() {
      setScorersLoading(true);
      try {
        const players = await getTopScorers(selectedLeague.id, selectedSeason);
        if (isCurrent) setTopScorers(players);
      } catch {
        if (isCurrent) setTopScorers([]);
      } finally {
        if (isCurrent) setScorersLoading(false);
      }
    }

    if (activeTab === 'scorers') {
      loadScorers();
    }

    return () => {
      isCurrent = false;
    };
  }, [selectedLeague, selectedSeason, activeTab]);

  const handleSelectLeague = (league: (typeof POPULAR_LEAGUES)[number]) => {
    setSelectedLeague(league);
    setSelectedSeason(league.season);
  };

  const handleOpenFixture = async (match: LiveMatch) => {
    setSelectedMatch(match);
    setFixtureLoading(true);
    setFixtureData(null);
    try {
      if (match.fixture) {
        const data = await getFixtureDetails(match.fixture);
        if (data && data.ok !== false) {
          setFixtureData(data);
        }
      }
    } catch {
      // ignore missing details for upcoming fixtures
    } finally {
      setFixtureLoading(false);
    }
  };

  const liveCount = useMemo(() => matches.filter((m) => m.live).length, [matches]);
  const upcomingCount = useMemo(() => matches.filter((m) => !m.live).length, [matches]);

  const filteredMatches = useMemo(() => {
    return matches.filter((m) => {
      if (matchFilter === 'live' && !m.live) return false;
      if (matchFilter === 'upcoming' && m.live) return false;
      if (matchSearch.trim()) {
        const q = matchSearch.toLowerCase();
        const hay = `${m.home?.name || ''} ${m.away?.name || ''} ${m.league?.name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [matches, matchFilter, matchSearch]);

  return (
    <div className="min-h-screen bg-[#0d0d0d] text-white pt-24 pb-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-8">
        <div>
          <p className="text-xs font-semibold text-[#ff6b35] tracking-wide mb-1">
            Football Center
          </p>
          <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight text-balance">
            Live Matches, Standings & Top Scorers
          </h1>
          <p className="text-sm text-gray-400 mt-1.5 max-w-2xl">
            Follow live football scores, today&apos;s fixtures, league tables, and top goalscorers in real time.
          </p>
        </div>

        {/* Section Tabs */}
        <div className="flex items-center gap-1 p-1.5 bg-[#141414] border border-[#262626] rounded-xl self-start lg:self-auto overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setActiveTab('matches')}
            className={`min-h-[40px] flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'matches'
                ? 'bg-[#ff6b35] text-black'
                : 'text-gray-300 hover:text-white'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>Matches ({matches.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('standings')}
            className={`min-h-[40px] flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'standings'
                ? 'bg-[#ff6b35] text-black'
                : 'text-gray-300 hover:text-white'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>Standings</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('scorers')}
            className={`min-h-[40px] flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'scorers'
                ? 'bg-[#ff6b35] text-black'
                : 'text-gray-300 hover:text-white'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            <span>Top Scorers</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('channels')}
            className={`min-h-[40px] flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'channels'
                ? 'bg-[#ff6b35] text-black'
                : 'text-gray-300 hover:text-white'
            }`}
          >
            <Tv className="w-3.5 h-3.5" />
            <span>Live TV</span>
          </button>
        </div>
      </div>

      {/* TAB 1: LIVE & UPCOMING MATCHES */}
      {activeTab === 'matches' && (
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#141414] border border-[#262626] rounded-2xl p-3 sm:p-4">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setMatchFilter('all')}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  matchFilter === 'all'
                    ? 'bg-[#ff6b35] text-black'
                    : 'bg-[#1c1c1e] text-gray-300 hover:text-white'
                }`}
              >
                All ({matches.length})
              </button>
              <button
                type="button"
                onClick={() => setMatchFilter('live')}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  matchFilter === 'live'
                    ? 'bg-[#ff6b35] text-black'
                    : 'bg-[#1c1c1e] text-gray-300 hover:text-white'
                }`}
              >
                Live Now ({liveCount})
              </button>
              <button
                type="button"
                onClick={() => setMatchFilter('upcoming')}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  matchFilter === 'upcoming'
                    ? 'bg-[#ff6b35] text-black'
                    : 'bg-[#1c1c1e] text-gray-300 hover:text-white'
                }`}
              >
                Upcoming ({upcomingCount})
              </button>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={matchSearch}
                  onChange={(e) => setMatchSearch(e.target.value)}
                  placeholder="Search team or league..."
                  className="w-full min-h-[38px] bg-[#0d0d0d] border border-[#262626] focus:border-[#ff6b35] focus:outline-none rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-gray-500"
                />
              </div>

              <button
                type="button"
                onClick={fetchMatches}
                disabled={matchesLoading}
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#1c1c1e] hover:bg-[#262626] text-xs font-semibold text-gray-200 flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
                title="Refresh matches"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${matchesLoading ? 'animate-spin text-[#ff6b35]' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            </div>
          </div>

          {matchesLoading && matches.length === 0 ? (
            <div className="py-24 text-center">
              <div className="w-10 h-10 border-4 border-[#ff6b35] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-gray-400 text-sm">Loading matches...</p>
            </div>
          ) : filteredMatches.length === 0 ? (
            <div className="py-16 text-center bg-[#141414] rounded-2xl border border-[#262626] p-8 max-w-lg mx-auto">
              <Radio className="w-10 h-10 text-gray-600 mx-auto mb-3" />
              <h2 className="text-base font-bold text-white mb-1">
                {matchFilter === 'live' ? 'No Live Matches Right Now' : 'No Matches Found'}
              </h2>
              <p className="text-gray-400 text-xs leading-relaxed mb-4">
                {matchFilter === 'live'
                  ? 'No games are currently in play. Switch to All Matches to view upcoming kickoffs.'
                  : 'Try clearing your search or checking League Standings and Top Scorers.'}
              </p>
              {matchFilter === 'live' ? (
                <button
                  type="button"
                  onClick={() => setMatchFilter('all')}
                  className="px-4 py-2 bg-[#ff6b35] text-black text-xs font-bold rounded-lg hover:bg-[#ff8354] transition-colors cursor-pointer"
                >
                  Show All Matches
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveTab('standings')}
                  className="px-4 py-2 bg-[#ff6b35] text-black text-xs font-bold rounded-lg hover:bg-[#ff8354] transition-colors cursor-pointer"
                >
                  View Standings
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredMatches.map((m) => {
                const homeScore = m.score?.home ?? (m.live ? 0 : '-');
                const awayScore = m.score?.away ?? (m.live ? 0 : '-');
                const isLive = m.live;
                const hasStreams = Boolean(m.streams && m.streams.length > 0);
                const kickoffDate = m.kickoff
                  ? new Date(m.kickoff).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                  : 'Scheduled';

                return (
                  <div
                    key={m.id || m.fixture}
                    onClick={() => handleOpenFixture(m)}
                    className="bg-[#141414] hover:bg-[#191919] rounded-xl p-4 border border-[#262626] hover:border-[#ff6b35]/60 transition-colors cursor-pointer group flex flex-col justify-between"
                  >
                    {/* Header with clean unboxed metadata */}
                    <div className="flex items-center justify-between mb-4 pb-2.5 border-b border-[#242424] text-xs">
                      <div className="flex items-center gap-2 min-w-0 pr-2">
                        {m.league?.img ? (
                          <img
                            src={m.league.img}
                            alt={m.league.name}
                            referrerPolicy="no-referrer"
                            className="w-4 h-4 object-contain shrink-0"
                          />
                        ) : (
                          <Trophy className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                        )}
                        <span className="text-gray-300 font-medium truncate">
                          {m.league?.name || 'Football'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isLive ? (
                          <span className="text-[11px] font-black text-red-400 flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                            <span>LIVE {m.state ? `· ${m.state}` : ''}</span>
                          </span>
                        ) : (
                          <span className="text-gray-400 text-[11px] font-mono tabular-nums flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            <span>{kickoffDate}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Teams & Score */}
                    <div className="space-y-3 my-1">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {m.home?.img ? (
                            <img
                              src={m.home.img}
                              alt={m.home.name}
                              referrerPolicy="no-referrer"
                              className="w-6 h-6 object-contain shrink-0"
                            />
                          ) : (
                            <Shield className="w-5 h-5 text-gray-500 shrink-0" />
                          )}
                          <span className="font-semibold text-sm text-white truncate">
                            {m.home?.name || 'Home'}
                          </span>
                        </div>
                        <span className="font-mono tabular-nums text-base font-black text-white px-2.5 py-0.5 bg-[#0d0d0d] rounded border border-white/5 min-w-[32px] text-center">
                          {homeScore}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {m.away?.img ? (
                            <img
                              src={m.away.img}
                              alt={m.away.name}
                              referrerPolicy="no-referrer"
                              className="w-6 h-6 object-contain shrink-0"
                            />
                          ) : (
                            <Shield className="w-5 h-5 text-gray-500 shrink-0" />
                          )}
                          <span className="font-semibold text-sm text-white truncate">
                            {m.away?.name || 'Away'}
                          </span>
                        </div>
                        <span className="font-mono tabular-nums text-base font-black text-white px-2.5 py-0.5 bg-[#0d0d0d] rounded border border-white/5 min-w-[32px] text-center">
                          {awayScore}
                        </span>
                      </div>
                    </div>

                    {/* Footer */}
                    <div className="mt-4 pt-3 border-t border-[#242424] flex items-center justify-between text-xs text-gray-400">
                      <span className="group-hover:text-[#ff6b35] transition-colors flex items-center gap-1.5 font-medium">
                        {hasStreams ? (
                          <>
                            <Play className="w-3 h-3 fill-current text-[#ff6b35]" />
                            <span className="text-[#ff6b35] font-bold">Watch Live Stream</span>
                          </>
                        ) : (
                          <span>Match Details &rarr;</span>
                        )}
                      </span>
                      {m.hot && (
                        <span className="flex items-center gap-1 text-[#ff6b35] text-[11px] font-semibold">
                          <Flame className="w-3.5 h-3.5 fill-current" />
                          <span>Featured</span>
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: LEAGUE STANDINGS */}
      {activeTab === 'standings' && (
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex gap-2 overflow-x-auto scrollbar-none pb-1">
              {POPULAR_LEAGUES.map((league) => {
                const isSelected = selectedLeague.id === league.id;
                return (
                  <button
                    key={league.id}
                    type="button"
                    onClick={() => handleSelectLeague(league)}
                    className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#ff6b35] text-black'
                        : 'bg-[#141414] text-gray-300 hover:text-white border border-[#262626]'
                    }`}
                  >
                    {league.name}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#141414] border border-[#262626] rounded-xl shrink-0 self-start sm:self-auto">
              {SEASONS.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setSelectedSeason(yr)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-colors cursor-pointer ${
                    selectedSeason === yr
                      ? 'bg-[#ff6b35] text-black'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  {yr}
                </button>
              ))}
            </div>
          </div>

          {standingsLoading ? (
            <div className="py-24 text-center">
              <div className="w-10 h-10 border-4 border-[#ff6b35] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-gray-400 text-sm">Loading league standings...</p>
            </div>
          ) : standings.length === 0 ? (
            <div className="py-16 text-center bg-[#141414] rounded-2xl border border-[#262626] p-8 max-w-lg mx-auto space-y-3">
              <Trophy className="w-10 h-10 text-gray-600 mx-auto" />
              <h2 className="text-base font-bold text-white">No Standings Available Yet</h2>
              <p className="text-gray-400 text-xs leading-relaxed">
                Standings for {selectedLeague.name} ({selectedSeason}) have not been published yet. Try another season or select Bundesliga or Champions League.
              </p>
              <div className="flex items-center justify-center gap-2 pt-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    const b = POPULAR_LEAGUES.find((l) => l.id === 78);
                    if (b) handleSelectLeague(b);
                  }}
                  className="px-3.5 py-2 rounded-lg bg-[#ff6b35] text-black text-xs font-bold hover:bg-[#ff8354] transition-colors cursor-pointer"
                >
                  View Bundesliga
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const cl = POPULAR_LEAGUES.find((l) => l.id === 2);
                    if (cl) handleSelectLeague(cl);
                  }}
                  className="px-3.5 py-2 rounded-lg bg-[#1c1c1e] text-white text-xs font-semibold hover:bg-[#262626] transition-colors cursor-pointer"
                >
                  View Champions League (2024)
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-[#141414] rounded-2xl border border-[#262626] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#1a1a1a] text-gray-400 text-[11px] font-bold tracking-wider border-b border-[#262626]">
                    <tr>
                      <th className="py-3.5 px-4 w-12 text-center">#</th>
                      <th className="py-3.5 px-4">Club</th>
                      <th className="py-3.5 px-3 text-center">MP</th>
                      <th className="py-3.5 px-3 text-center">W</th>
                      <th className="py-3.5 px-3 text-center">D</th>
                      <th className="py-3.5 px-3 text-center">L</th>
                      <th className="py-3.5 px-3 text-center hidden sm:table-cell">GF</th>
                      <th className="py-3.5 px-3 text-center hidden sm:table-cell">GA</th>
                      <th className="py-3.5 px-3 text-center">GD</th>
                      <th className="py-3.5 px-4 text-center text-white">PTS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#222]">
                    {standings.map((row, idx) => (
                      <tr
                        key={`${row.team?.id || idx}-${idx}`}
                        className="hover:bg-[#181818] transition-colors"
                      >
                        <td className="py-3 px-4 text-center font-mono tabular-nums font-bold text-xs text-gray-400">
                          {row.rank || idx + 1}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            {row.team?.logo ? (
                              <img
                                src={row.team.logo}
                                alt={row.team.name}
                                referrerPolicy="no-referrer"
                                className="w-6 h-6 object-contain shrink-0"
                              />
                            ) : (
                              <Shield className="w-5 h-5 text-gray-600 shrink-0" />
                            )}
                            <span className="font-semibold text-white text-xs sm:text-sm">
                              {row.team?.name || 'Club'}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center font-mono tabular-nums text-gray-300 text-xs">
                          {row.played}
                        </td>
                        <td className="py-3 px-3 text-center font-mono tabular-nums text-gray-300 text-xs">
                          {row.win}
                        </td>
                        <td className="py-3 px-3 text-center font-mono tabular-nums text-gray-300 text-xs">
                          {row.draw}
                        </td>
                        <td className="py-3 px-3 text-center font-mono tabular-nums text-gray-300 text-xs">
                          {row.lose}
                        </td>
                        <td className="py-3 px-3 text-center font-mono tabular-nums text-gray-400 text-xs hidden sm:table-cell">
                          {row.gf}
                        </td>
                        <td className="py-3 px-3 text-center font-mono tabular-nums text-gray-400 text-xs hidden sm:table-cell">
                          {row.ga}
                        </td>
                        <td className="py-3 px-3 text-center font-mono tabular-nums text-gray-300 text-xs">
                          {row.gd > 0 ? `+${row.gd}` : row.gd}
                        </td>
                        <td className="py-3 px-4 text-center font-mono tabular-nums font-black text-[#ff6b35] text-sm">
                          {row.points}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 3: TOP SCORERS */}
      {activeTab === 'scorers' && (
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex gap-2 overflow-x-auto scrollbar-none pb-1">
              {POPULAR_LEAGUES.map((league) => {
                const isSelected = selectedLeague.id === league.id;
                return (
                  <button
                    key={league.id}
                    type="button"
                    onClick={() => handleSelectLeague(league)}
                    className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#ff6b35] text-black'
                        : 'bg-[#141414] text-gray-300 hover:text-white border border-[#262626]'
                    }`}
                  >
                    {league.name}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#141414] border border-[#262626] rounded-xl shrink-0 self-start sm:self-auto">
              {SEASONS.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setSelectedSeason(yr)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-colors cursor-pointer ${
                    selectedSeason === yr
                      ? 'bg-[#ff6b35] text-black'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  {yr}
                </button>
              ))}
            </div>
          </div>

          {scorersLoading ? (
            <div className="py-24 text-center">
              <div className="w-10 h-10 border-4 border-[#ff6b35] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-gray-400 text-sm">Loading top scorers...</p>
            </div>
          ) : topScorers.length === 0 ? (
            <div className="py-16 text-center bg-[#141414] rounded-2xl border border-[#262626] p-8 max-w-lg mx-auto space-y-3">
              <Award className="w-10 h-10 text-gray-600 mx-auto" />
              <h2 className="text-base font-bold text-white">No Top Scorers Available Yet</h2>
              <p className="text-gray-400 text-xs leading-relaxed">
                Goalscorer stats for {selectedLeague.name} ({selectedSeason}) are not available yet. Try La Liga or Eredivisie.
              </p>
              <div className="flex items-center justify-center gap-2 pt-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    const laLiga = POPULAR_LEAGUES.find((l) => l.id === 140);
                    if (laLiga) handleSelectLeague(laLiga);
                  }}
                  className="px-3.5 py-2 rounded-lg bg-[#ff6b35] text-black text-xs font-bold hover:bg-[#ff8354] transition-colors cursor-pointer"
                >
                  View La Liga Scorers
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const ered = POPULAR_LEAGUES.find((l) => l.id === 88);
                    if (ered) handleSelectLeague(ered);
                  }}
                  className="px-3.5 py-2 rounded-lg bg-[#1c1c1e] text-white text-xs font-semibold hover:bg-[#262626] transition-colors cursor-pointer"
                >
                  View Eredivisie Scorers
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-[#141414] rounded-2xl border border-[#262626] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#1a1a1a] text-gray-400 text-[11px] font-bold tracking-wider border-b border-[#262626]">
                    <tr>
                      <th className="py-3.5 px-4 w-12 text-center">#</th>
                      <th className="py-3.5 px-4">Player</th>
                      <th className="py-3.5 px-4">Club</th>
                      <th className="py-3.5 px-3 text-center hidden sm:table-cell">Apps</th>
                      <th className="py-3.5 px-3 text-center hidden sm:table-cell">Assists</th>
                      <th className="py-3.5 px-3 text-center hidden md:table-cell">Rating</th>
                      <th className="py-3.5 px-4 text-center text-white">Goals</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#222]">
                    {topScorers.map((scorer, idx) => (
                      <tr key={scorer.player?.id || idx} className="hover:bg-[#181818] transition-colors">
                        <td className="py-3 px-4 text-center font-mono tabular-nums font-bold text-xs text-gray-400">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            {scorer.player?.photo ? (
                              <img
                                src={scorer.player.photo}
                                alt={scorer.player.name}
                                referrerPolicy="no-referrer"
                                className="w-8 h-8 rounded-full object-cover shrink-0 border border-white/10"
                              />
                            ) : (
                              <Shield className="w-6 h-6 text-gray-600 shrink-0" />
                            )}
                            <div className="min-w-0">
                              <span className="font-semibold text-white text-xs sm:text-sm block truncate">
                                {scorer.player?.name}
                              </span>
                              {scorer.player?.nationality && (
                                <span className="text-[11px] text-gray-400 block">
                                  {scorer.player.nationality}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            {scorer.team?.logo ? (
                              <img
                                src={scorer.team.logo}
                                alt={scorer.team.name}
                                referrerPolicy="no-referrer"
                                className="w-5 h-5 object-contain shrink-0"
                              />
                            ) : (
                              <Shield className="w-4 h-4 text-gray-600 shrink-0" />
                            )}
                            <span className="text-gray-300 text-xs sm:text-sm">{scorer.team?.name || '-'}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center font-mono tabular-nums text-gray-300 text-xs hidden sm:table-cell">
                          {scorer.games}
                        </td>
                        <td className="py-3 px-3 text-center font-mono tabular-nums text-gray-300 text-xs hidden sm:table-cell">
                          {scorer.assists}
                        </td>
                        <td className="py-3 px-3 text-center font-mono tabular-nums text-emerald-400 text-xs hidden md:table-cell">
                          {scorer.rating || '-'}
                        </td>
                        <td className="py-3 px-4 text-center font-mono tabular-nums font-black text-base text-[#ff6b35]">
                          {scorer.goals}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 4: LIVE SPORTS CHANNELS */}
      {activeTab === 'channels' && (
        <section className="space-y-6">
          {selectedChannel && selectedChannel.streams && selectedChannel.streams.length > 0 && (
            <div className="bg-[#141414] rounded-2xl border border-[#262626] p-4 sm:p-6">
              <div className="flex items-center justify-between mb-3 pb-3 border-b border-[#262626]">
                <div className="flex items-center gap-3">
                  <img
                    src={selectedChannel.logo}
                    alt={selectedChannel.name}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = '/channel1-logo.jpg';
                    }}
                    className="w-10 h-10 object-cover rounded-xl border border-white/10"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base sm:text-lg font-black text-white">{selectedChannel.name}</h2>
                      <span className="text-[11px] font-black text-red-400 flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                        <span>LIVE</span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <LiveStreamPlayer
                streams={selectedChannel.streams}
                title={selectedChannel.name}
                channelLogo={selectedChannel.logo}
              />
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {channels.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => setSelectedChannel(ch)}
                className="p-4 rounded-2xl border bg-[#141414] border-[#ff6b35] flex items-center gap-4 text-left cursor-pointer"
              >
                <div className="relative w-14 h-14 rounded-xl overflow-hidden bg-black/60 border border-white/10 shrink-0 flex items-center justify-center">
                  <img
                    src={ch.logo}
                    alt={ch.name}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = '/channel1-logo.jpg';
                    }}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <h3 className="font-black text-white text-base truncate">{ch.name}</h3>
                  <p className="text-xs text-[#ff6b35] font-semibold mt-0.5 flex items-center gap-1">
                    <Play className="w-3 h-3 fill-current" />
                    <span>Broadcasting Live</span>
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Match Details & Live Broadcast Modal */}
      {selectedMatch && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-[#141414] border border-[#2a2a2a] rounded-2xl max-w-3xl w-full p-5 sm:p-7 shadow-2xl relative animate-fadeIn my-auto max-h-[92vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setSelectedMatch(null)}
              className="absolute top-4 right-4 p-2 rounded-full bg-[#262626] text-gray-400 hover:text-white transition-colors z-10 cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center mb-4">
              <p className="text-xs font-semibold text-[#ff6b35]">
                {selectedMatch.league?.name || 'Match Center'}
              </p>
              <h2 className="text-xl font-black text-white mt-1">
                {selectedMatch.home?.name || 'Home'} vs {selectedMatch.away?.name || 'Away'}
              </h2>
            </div>

            {selectedMatch.streams && selectedMatch.streams.length > 0 && (
              <div className="mb-4">
                <LiveStreamPlayer
                  streams={selectedMatch.streams}
                  title={`${selectedMatch.home?.name} vs ${selectedMatch.away?.name}`}
                />
              </div>
            )}

            <div className="flex items-center justify-between gap-4 py-4 px-4 bg-[#1a1a1a] rounded-xl border border-[#262626] my-4">
              <div className="text-center flex-1">
                {selectedMatch.home?.img ? (
                  <img
                    src={selectedMatch.home.img}
                    alt={selectedMatch.home.name}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 object-contain mx-auto mb-2"
                  />
                ) : (
                  <Shield className="w-10 h-10 text-gray-500 mx-auto mb-2" />
                )}
                <span className="font-bold text-sm block text-white">{selectedMatch.home?.name || 'Home'}</span>
              </div>

              <div className="text-center px-4">
                <span className="text-3xl font-black font-mono tabular-nums text-white block">
                  {selectedMatch.score?.home ?? (selectedMatch.live ? 0 : '-')} - {selectedMatch.score?.away ?? (selectedMatch.live ? 0 : '-')}
                </span>
                <span className={`text-[11px] font-bold mt-1 block ${selectedMatch.live ? 'text-red-400' : 'text-gray-400'}`}>
                  {selectedMatch.live
                    ? `LIVE ${selectedMatch.state ? `· ${selectedMatch.state}` : ''}`
                    : selectedMatch.kickoff
                    ? new Date(selectedMatch.kickoff).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : 'Scheduled'}
                </span>
              </div>

              <div className="text-center flex-1">
                {selectedMatch.away?.img ? (
                  <img
                    src={selectedMatch.away.img}
                    alt={selectedMatch.away.name}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 object-contain mx-auto mb-2"
                  />
                ) : (
                  <Shield className="w-10 h-10 text-gray-500 mx-auto mb-2" />
                )}
                <span className="font-bold text-sm block text-white">{selectedMatch.away?.name || 'Away'}</span>
              </div>
            </div>

            {fixtureLoading ? (
              <div className="py-6 text-center text-xs text-gray-400">
                <div className="w-6 h-6 border-2 border-[#ff6b35] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                <span>Loading match details...</span>
              </div>
            ) : fixtureData && (fixtureData.venue || fixtureData.referee || fixtureData.events?.length > 0) ? (
              <div className="bg-[#181818] p-4 rounded-xl border border-[#262626] text-xs text-gray-300 space-y-2 mb-4">
                <div className="flex justify-between border-b border-[#262626] pb-1.5 font-semibold text-gray-400">
                  <span>Venue: {fixtureData.venue?.name || 'Stadium'}</span>
                  <span>Referee: {fixtureData.referee || 'Official'}</span>
                </div>
                {fixtureData.events && fixtureData.events.length > 0 && (
                  <div className="pt-2">
                    <span className="font-bold text-white block mb-1 text-xs">Match Events:</span>
                    <div className="space-y-1">
                      {fixtureData.events.slice(-6).map((ev: any, idx: number) => (
                        <div key={idx} className="flex items-center justify-between text-[11px] text-gray-400">
                          <span>{ev.time?.elapsed}&apos; {ev.player?.name} ({ev.team?.name})</span>
                          <span className="font-mono text-[#ff6b35]">{ev.type}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : null}

            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => setSelectedMatch(null)}
                className="w-full py-2.5 bg-[#ff6b35] text-black font-bold text-xs rounded-xl hover:bg-[#ff8354] transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
