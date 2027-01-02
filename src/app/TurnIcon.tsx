/** Next to the name of the player whose turn it is. */
export const TurnIcon = ({ isMe }: { isMe: boolean }) => (
  <img className="turn-icon" src="/tokens/wizard.webp" alt={isMe ? 'Es tu turno' : 'Es su turno'} draggable={false} />
)
