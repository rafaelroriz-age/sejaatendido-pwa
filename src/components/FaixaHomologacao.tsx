/** Faixa fixa da homologação (main.tsx, só com VITE_AMBIENTE=homologacao). Não captura cliques. */
export default function FaixaHomologacao() {
  return (
    <div
      role="note"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 9999,
        padding: '2px 8px',
        background: '#5B21B6',
        color: '#FFFFFF',
        fontSize: 12,
        fontWeight: 700,
        textAlign: 'center',
        pointerEvents: 'none',
      }}
    >
      HOMOLOGAÇÃO — dados fictícios
    </div>
  );
}
