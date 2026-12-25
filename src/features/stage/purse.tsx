import { useEffect, useState } from 'react'
import { useLanguage } from '@/contexts/language-context'
import { COIN_EVENT, GOLD, stageSignal } from '@/features/stage/lib/signal'

/** Counter of the coins from broken crates. It shows for a moment after each coin. */
export default function Purse() {
  const { t } = useLanguage()
  const [coins, setCoins] = useState(0)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    let timer = 0

    const onCoin = () => {
      setCoins(((stageSignal.coins - 1) % GOLD) + 1)
      setShown(true)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setShown(false), 4500)
    }

    window.addEventListener(COIN_EVENT, onCoin)

    return () => {
      window.clearTimeout(timer)
      window.removeEventListener(COIN_EVENT, onCoin)
    }
  }, [])

  return (
    <p data-part="purse" role="status" data-on={shown || undefined}>
      {coins > 0 && (
        <>
          <strong>
            {coins}/{GOLD}
          </strong>
          {coins === GOLD ? t.coins.done : t.coins.goal}
        </>
      )}
    </p>
  )
}
