import "./startup-screen.css";

export function StartupScreen() {
  return (
    <section className="startup-screen" aria-label="Iniciando Stefani">
      <div className="startup-screen__center">
        <img src="/icon-192.png" width={72} height={72} alt="" className="startup-screen__icon" />
        <h1 className="startup-screen__title">Stefani</h1>
        <p className="startup-screen__status" role="status">Cargando tu biblioteca…</p>
        <div className="startup-screen__meter" aria-hidden="true">
          <i /><i /><i /><i /><i />
        </div>
      </div>
      <p className="startup-screen__byline">Creado por <strong>@LuiisDev21</strong> · GitHub</p>
    </section>
  );
}
