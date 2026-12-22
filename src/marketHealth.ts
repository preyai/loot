import type { MarketSnapshot } from './types'

export const MARKET_TTL = 3 * 60 * 60 * 1000
export const MARKET_RETRY = 5 * 60_000

export const validRate = (rate: number) => Number.isFinite(rate) && rate > 0

export function validRates(rates: MarketSnapshot['rates']) {
  return validRate(rates.exalted) && validRate(rates.chaos)
}

export function completeMarket(snapshot: MarketSnapshot) {
  return validRates(snapshot.rates) && snapshot.items.length > 0 && !snapshot.failed.length
}

export function staleMarket(snapshot: MarketSnapshot) {
  return !(Date.now() - Date.parse(snapshot.fetchedAt) <= MARKET_TTL)
}
