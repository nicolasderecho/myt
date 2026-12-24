import { useState } from 'react'
import { httpLobbyApi } from './app/api'
import { loadIdentity } from './app/identity'
import { LobbyPage } from './app/LobbyPage'
import { RoomPage } from './app/RoomPage'
import { navigate, roomPath, useRoute } from './app/router'
import { randomRng } from './shared/rng'

export default function App() {
  const [me] = useState(() => loadIdentity(localStorage, randomRng()))
  const route = useRoute()

  if (route.page === 'room') {
    return <RoomPage key={route.roomId} roomId={route.roomId} me={me} onLeave={() => navigate('/')} />
  }
  return <LobbyPage me={me} api={httpLobbyApi} onJoin={(id) => navigate(roomPath(id))} />
}
