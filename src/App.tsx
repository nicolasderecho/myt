import { useState } from 'react'
import { httpLobbyApi } from './app/api'
import { loadIdentity } from './app/identity'
import { LobbyPage } from './app/LobbyPage'
import { RoomPage } from './app/RoomPage'
import { navigate, roomPath, useRoute } from './app/router'
import { randomRng } from './shared/rng'

/**
 * After leaving a room, the server needs a moment to notice. Without this, the lobby
 * would still count me in that room, and it doesn't refresh by itself.
 */
const AFTER_ROOM_DELAY_MS = 500

export default function App() {
  const [me] = useState(() => loadIdentity(localStorage, randomRng()))
  const route = useRoute()
  const [visitedRoom, setVisitedRoom] = useState(route.page === 'room')

  if (route.page === 'room') {
    return <RoomPage key={route.roomId} roomId={route.roomId} me={me} onLeave={() => navigate('/')} />
  }

  function enterRoom(id: string) {
    setVisitedRoom(true)
    navigate(roomPath(id))
  }
  return (
    <LobbyPage me={me} api={httpLobbyApi} onJoin={enterRoom} loadDelayMs={visitedRoom ? AFTER_ROOM_DELAY_MS : 0} />
  )
}
