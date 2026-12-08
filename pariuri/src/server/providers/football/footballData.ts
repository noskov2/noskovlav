/**
 * football-data.org, plan Free (OPTIONAL): 10 requesturi/minut, ligile mari, sezonul curent.
 * Il folosim doar pentru istoricul de goluri (un request = tot sezonul unei competitii),
 * ca sa nu consumam din cele 100 de requesturi API-Football.
 */
import { apiGet } from '../http.js';
import { config } from '../../config.js';

export const enabled = () => !!config.footballDataKey;

export interface FdMatch { id: number; date: string; home: string; away: string; hg: number; ag: number }

export function parseMatches(j: any): FdMatch[] {
  return (j.matches || [])
    .filter((m: any) => m.status === 'FINISHED' && m.score?.fullTime?.home != null)
    .map((m: any) => ({
      id: m.id,
      date: m.utcDate,
      home: m.homeTeam?.shortName || m.homeTeam?.name,
      away: m.awayTeam?.shortName || m.awayTeam?.name,
      // regularTime exista cand meciul a avut prelungiri
      hg: m.score.regularTime?.home ?? m.score.fullTime.home,
      ag: m.score.regularTime?.away ?? m.score.fullTime.away,
    }));
}

export async function finishedMatches(code: string): Promise<FdMatch[]> {
  const j = await apiGet('football-data', {
    url: `https://api.football-data.org/v4/competitions/${code}/matches?status=FINISHED`,
    headers: { 'X-Auth-Token': config.footballDataKey },
    ttlSec: 12 * 3600,
  });
  return parseMatches(j);
}
