
export function LogoSimbolo({ size = 38 }: { size?: number }) {
  return (
    <img
      src="/favicon.png"
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      className="logo-symbol"
    />
  )
}

export function Marca({ dark = false }: { dark?: boolean }) {
  return (
    <div className={`brand ${dark ? "brand-dark" : ""}`}>
      <LogoSimbolo />
      <span>Saldo</span>
      <b>+</b>
    </div>
  )
}
