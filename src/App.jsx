import { useState, useEffect } from 'react'
import { Geolocation } from '@capacitor/geolocation'
import { LocalNotifications } from '@capacitor/local-notifications'
import { supabase } from './lib/supabase'

const TIPOS_SANGUINEOS = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+']

export default function App() {
  const [tela, setTela] = useState('login')
  const [user, setUser] = useState(null)

  // Tela 01: Login / Cadastro
  const [modoCadastro, setModoCadastro] = useState(false)
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [authMsg, setAuthMsg] = useState('')
  const [carregandoAuth, setCarregandoAuth] = useState(false)

  // Tela 02: Feed (CRUD real no Supabase)
  const [campanhas, setCampanhas] = useState([])
  const [filtroTipo, setFiltroTipo] = useState('Todos')
  const [carregandoFeed, setCarregandoFeed] = useState(false)
  const [notificacaoBanner, setNotificacaoBanner] = useState(null)

  // Tela 03: Criar Alerta
  const [hemocentro, setHemocentro] = useState('')
  const [tipoSanguineo, setTipoSanguineo] = useState('O-')
  const [urgencia, setUrgencia] = useState('Crítica')
  const [latitude, setLatitude] = useState(null)
  const [longitude, setLongitude] = useState(null)
  const [capturandoGps, setCapturandoGps] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [erroForm, setErroForm] = useState('')

  // Verifica se já existe sessão ativa ao abrir
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        setUser(session.user)
        setTela('feed')
      }
    })
  }, [])

  // Busca os dados reais da tabela campanhas_sangue
  useEffect(() => {
    if (tela === 'feed' && user) {
      buscarCampanhas()
    }
  }, [tela, user])

  async function buscarCampanhas() {
    setCarregandoFeed(true)
    const { data, error } = await supabase
      .from('campanhas_sangue')
      .select('*')

    if (!error && data) {
      setCampanhas(data)
    }
    setCarregandoFeed(false)
  }

  // --- TELA 01: LOGIN / CADASTRO REAL NO SUPABASE AUTH ---
  async function handleAuth(e) {
    e.preventDefault()
    setAuthMsg('')
    setCarregandoAuth(true)

    if (modoCadastro) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password: senha,
      })

      if (error) {
        setAuthMsg(`Erro: ${error.message}`)
      } else if (!data.session) {
        setAuthMsg(
          'Conta criada! Desative "Confirm email" em Authentication > Providers > Email no Supabase e faça login.'
        )
        setModoCadastro(false)
      } else {
        setUser(data.user)
        setTela('feed')
      }
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password: senha,
      })

      if (error) {
        setAuthMsg(`Erro: ${error.message}`)
      } else {
        setUser(data.user)
        setTela('feed')
      }
    }

    setCarregandoAuth(false)
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    setUser(null)
    setCampanhas([])
    setTela('login')
  }

  // --- TELA 03: GPS NATIVO ---
  async function capturarLocalizacao() {
    setCapturandoGps(true)
    try {
      const pos = await Geolocation.getCurrentPosition({ enableHighAccuracy: true })
      setLatitude(Number(pos.coords.latitude.toFixed(6)))
      setLongitude(Number(pos.coords.longitude.toFixed(6)))
    } catch {
      if ('geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            setLatitude(Number(pos.coords.latitude.toFixed(6)))
            setLongitude(Number(pos.coords.longitude.toFixed(6)))
          },
          () => {
            setLatitude(-23.501532)
            setLongitude(-47.452618)
          }
        )
      } else {
        setLatitude(-23.501532)
        setLongitude(-47.452618)
      }
    } finally {
      setCapturandoGps(false)
    }
  }

  // --- TELA 03: INSERT REAL NA TABELA campanhas_sangue + NOTIFICAÇÃO ---
  async function handleCriarAlerta(e) {
    e.preventDefault()
    if (!hemocentro.trim() || !user) return
    setErroForm('')
    setSalvando(true)

    const latFinal = latitude ?? -23.501532
    const lngFinal = longitude ?? -47.452618

    const { data, error } = await supabase
      .from('campanhas_sangue')
      .insert([
        {
          user_id: user.id,
          hemocentro: hemocentro.trim(),
          tipo_sanguineo: tipoSanguineo,
          urgencia,
          latitude: latFinal,
          longitude: lngFinal,
        },
      ])
      .select()

    if (error) {
      setErroForm(`Erro ao salvar no Supabase: ${error.message}`)
      setSalvando(false)
      return
    }

    if (data && data[0]) {
      setCampanhas((prev) => [data[0], ...prev])
    }

    // Notificação nativa (@capacitor/local-notifications)
    try {
      await LocalNotifications.requestPermissions()
      await LocalNotifications.schedule({
        notifications: [
          {
            title: `🩸 Urgência ${urgencia}: Sangue ${tipoSanguineo}`,
            body: `${hemocentro.trim()} precisa de doadores agora!`,
            id: Math.floor(Math.random() * 10000),
            schedule: { at: new Date(Date.now() + 500) },
          },
        ],
      })
    } catch {
      // Ignora em ambiente web sem bridge Android/iOS
    }

    setNotificacaoBanner({
      titulo: `Salvo no Banco & Notificado • Sangue ${tipoSanguineo}`,
      mensagem: `${hemocentro.trim()} (${urgencia})`,
    })
    setTimeout(() => setNotificacaoBanner(null), 5000)

    setHemocentro('')
    setLatitude(null)
    setLongitude(null)
    setSalvando(false)
    setTela('feed')
  }

  // --- TELA 02: UPDATE REAL NO SUPABASE ---
  async function alternarUrgencia(campanha) {
    const novaUrgencia = campanha.urgencia === 'Crítica' ? 'Alta' : 'Crítica'

    const { error } = await supabase
      .from('campanhas_sangue')
      .update({ urgencia: novaUrgencia })
      .eq('id', campanha.id)

    if (!error) {
      setCampanhas((prev) =>
        prev.map((c) => (c.id === campanha.id ? { ...c, urgencia: novaUrgencia } : c))
      )
    }
  }

  // --- TELA 02: DELETE REAL NO SUPABASE ---
  async function excluirCampanha(id) {
    const { error } = await supabase
      .from('campanhas_sangue')
      .delete()
      .eq('id', id)

    if (!error) {
      setCampanhas((prev) => prev.filter((c) => c.id !== id))
    }
  }

  const campanhasFiltradas =
    filtroTipo === 'Todos'
      ? campanhas
      : campanhas.filter((c) => c.tipo_sanguineo === filtroTipo)

  return (
    <div className="min-h-screen bg-slate-200 flex justify-center">
      <div className="w-full max-w-md bg-slate-50 min-h-screen shadow-xl flex flex-col relative overflow-hidden">
        {notificacaoBanner && (
          <div className="bg-slate-900 text-white px-4 py-3 m-3 rounded-2xl shadow-lg flex items-center gap-3 z-50">
            <span className="text-2xl">🔔</span>
            <div className="text-xs">
              <p className="font-bold text-red-400">{notificacaoBanner.titulo}</p>
              <p className="text-slate-200">{notificacaoBanner.mensagem}</p>
            </div>
          </div>
        )}

        {/* TELA 01: LOGIN / CADASTRO */}
        {tela === 'login' && (
          <div className="flex-1 flex flex-col justify-between p-6 bg-gradient-to-b from-red-600 to-red-700 text-white">
            <div className="mt-10 text-center">
              <div className="w-20 h-20 bg-white/20 backdrop-blur rounded-3xl mx-auto flex items-center justify-center text-4xl shadow-inner mb-4">
                🩸
              </div>
              <span className="text-xs uppercase tracking-widest bg-white/20 px-3 py-1 rounded-full font-semibold">
                Tela 01 • Acesso
              </span>
              <h1 className="text-3xl font-extrabold mt-3 tracking-tight">
                DoaSangue Radar
              </h1>
              <p className="text-red-100 text-sm mt-2">
                Alertas geolocalizados de estoques críticos nos hemocentros da região.
              </p>
            </div>

            <form
              onSubmit={handleAuth}
              className="bg-white text-slate-800 rounded-3xl p-6 shadow-xl space-y-4 my-6"
            >
              <div className="flex rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setModoCadastro(false)
                    setAuthMsg('')
                  }}
                  className={`flex-1 py-2 text-sm font-semibold rounded-lg transition ${
                    !modoCadastro ? 'bg-white text-red-600 shadow-sm' : 'text-slate-500'
                  }`}
                >
                  Entrar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setModoCadastro(true)
                    setAuthMsg('')
                  }}
                  className={`flex-1 py-2 text-sm font-semibold rounded-lg transition ${
                    modoCadastro ? 'bg-white text-red-600 shadow-sm' : 'text-slate-500'
                  }`}
                >
                  Cadastrar
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  E-mail
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="aluno17@teste.com"
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-red-500 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Senha (mínimo 6 caracteres)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  placeholder="123456"
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-red-500 text-sm"
                />
              </div>

              {authMsg && (
                <p className="text-xs text-red-600 bg-red-50 p-2.5 rounded-lg">{authMsg}</p>
              )}

              <button
                type="submit"
                disabled={carregandoAuth}
                className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-3.5 rounded-xl shadow-md transition"
              >
                {carregandoAuth
                  ? 'Conectando ao Supabase...'
                  : modoCadastro
                  ? 'Criar Conta no Supabase'
                  : 'Entrar no Radar'}
              </button>
            </form>

            <p className="text-center text-xs text-red-200">
              MVP Aluno 17 • Capacitor + Supabase
            </p>
          </div>
        )}

        {/* TELA 02: PEDIDOS URGENTES (FEED / CRUD) */}
        {tela === 'feed' && (
          <div className="flex-1 flex flex-col">
            <header className="bg-red-600 text-white px-5 pt-6 pb-5 rounded-b-3xl shadow-md">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[11px] uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full font-semibold">
                    Tela 02 • Feed CRUD
                  </span>
                  <h2 className="text-2xl font-extrabold mt-1">Pedidos Urgentes</h2>
                  <p className="text-[11px] text-red-100 truncate max-w-[220px]">
                    Logado como: {user?.email}
                  </p>
                </div>
                <button
                  onClick={handleLogout}
                  className="text-xs bg-red-700 hover:bg-red-800 px-3 py-2 rounded-xl font-medium"
                >
                  Sair
                </button>
              </div>

              <div className="flex gap-2 overflow-x-auto mt-4 pb-1">
                {['Todos', ...TIPOS_SANGUINEOS].map((tipo) => (
                  <button
                    key={tipo}
                    onClick={() => setFiltroTipo(tipo)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 transition ${
                      filtroTipo === tipo
                        ? 'bg-white text-red-600 shadow'
                        : 'bg-red-700/70 text-red-100 hover:bg-red-700'
                    }`}
                  >
                    {tipo}
                  </button>
                ))}
              </div>
            </header>

            <main className="flex-1 p-4 space-y-3 pb-24 overflow-y-auto">
              {carregandoFeed ? (
                <p className="text-center py-12 text-slate-400 text-sm">
                  Carregando dados do Supabase...
                </p>
              ) : campanhasFiltradas.length === 0 ? (
                <div className="text-center py-12 text-slate-400 text-sm space-y-2">
                  <p>Nenhum alerta cadastrado no banco ainda.</p>
                  <p className="text-xs">
                    Clique no botão abaixo para criar o primeiro registro na tabela{' '}
                    <strong>campanhas_sangue</strong>.
                  </p>
                </div>
              ) : (
                campanhasFiltradas.map((item) => (
                  <div
                    key={item.id}
                    className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex items-center gap-4"
                  >
                    <div className="w-14 h-14 rounded-2xl bg-red-50 border-2 border-red-200 flex flex-col items-center justify-center shrink-0">
                      <span className="text-lg font-black text-red-600 leading-none">
                        {item.tipo_sanguineo}
                      </span>
                      <span className="text-[10px] text-red-400 font-semibold mt-0.5">
                        TIPO
                      </span>
                    </div>

                    <div className="flex-1 min-w-0">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                          item.urgencia === 'Crítica'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        ● {item.urgencia}
                      </span>
                      <h3 className="font-bold text-slate-800 text-sm truncate mt-1">
                        {item.hemocentro}
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        📍 {item.latitude}, {item.longitude}
                      </p>

                      {item.user_id === user?.id && (
                        <div className="flex gap-2 mt-2.5">
                          <button
                            onClick={() => alternarUrgencia(item)}
                            className="text-[11px] font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded-lg"
                          >
                            Alternar Urgência
                          </button>
                          <button
                            onClick={() => excluirCampanha(item.id)}
                            className="text-[11px] font-semibold text-red-600 bg-red-50 hover:bg-red-100 px-2.5 py-1 rounded-lg"
                          >
                            Excluir
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </main>

            <div className="p-4 bg-gradient-to-t from-slate-50 via-slate-50 to-transparent sticky bottom-0">
              <button
                onClick={() => setTela('criar')}
                className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-4 rounded-2xl shadow-lg flex items-center justify-center gap-2 transition"
              >
                <span className="text-xl leading-none">+</span>
                <span>Criar Alerta de Doação</span>
              </button>
            </div>
          </div>
        )}

        {/* TELA 03: CRIAR ALERTA DE DOAÇÃO (GPS + NOTIFICAÇÕES) */}
        {tela === 'criar' && (
          <div className="flex-1 flex flex-col">
            <header className="bg-slate-900 text-white px-5 pt-6 pb-5 rounded-b-3xl shadow-md">
              <div className="flex items-center justify-between">
                <button
                  onClick={() => setTela('feed')}
                  className="text-xs bg-white/15 hover:bg-white/25 px-3 py-2 rounded-xl font-semibold"
                >
                  ← Voltar
                </button>
                <span className="text-[11px] uppercase tracking-wider bg-red-600 px-2.5 py-0.5 rounded-full font-semibold">
                  Tela 03 • Hardware Nativo
                </span>
              </div>
              <h2 className="text-2xl font-extrabold mt-3">Criar Alerta de Doação</h2>
              <p className="text-slate-300 text-xs mt-1">
                Salva na tabela campanhas_sangue com GPS e dispara notificação.
              </p>
            </header>

            <form onSubmit={handleCriarAlerta} className="flex-1 p-5 space-y-5 overflow-y-auto">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                  Hemocentro / Hospital
                </label>
                <input
                  type="text"
                  required
                  value={hemocentro}
                  onChange={(e) => setHemocentro(e.target.value)}
                  placeholder="Ex: Hemonúcleo de Sorocaba"
                  className="w-full px-4 py-3 rounded-xl bg-white border border-slate-200 focus:outline-none focus:border-red-500 text-sm shadow-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                  Tipo Sanguíneo em Falta
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {TIPOS_SANGUINEOS.map((tipo) => (
                    <button
                      type="button"
                      key={tipo}
                      onClick={() => setTipoSanguineo(tipo)}
                      className={`py-2.5 rounded-xl font-extrabold text-sm border transition ${
                        tipoSanguineo === tipo
                          ? 'bg-red-600 text-white border-red-600 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-red-300'
                      }`}
                    >
                      {tipo}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                  Nível de Urgência
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {['Crítica', 'Alta', 'Moderada'].map((nivel) => (
                    <button
                      type="button"
                      key={nivel}
                      onClick={() => setUrgencia(nivel)}
                      className={`py-2.5 rounded-xl font-bold text-xs border transition ${
                        urgencia === nivel
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      {nivel}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">
                    Localização GPS (@capacitor/geolocation)
                  </span>
                  {latitude && (
                    <span className="text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                      Capturado ✓
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={capturarLocalizacao}
                  disabled={capturandoGps}
                  className="w-full py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center justify-center gap-2 transition"
                >
                  <span>📍</span>
                  <span>
                    {capturandoGps
                      ? 'Obtendo coordenadas...'
                      : 'Capturar Localização Atual (GPS)'}
                  </span>
                </button>

                <div className="grid grid-cols-2 gap-2 text-xs text-slate-500 bg-slate-50 p-2.5 rounded-xl">
                  <div>
                    <span className="font-semibold">Lat:</span>{' '}
                    {latitude ?? 'Não capturada'}
                  </div>
                  <div>
                    <span className="font-semibold">Lng:</span>{' '}
                    {longitude ?? 'Não capturada'}
                  </div>
                </div>
              </div>

              {erroForm && (
                <p className="text-xs text-red-600 bg-red-50 p-3 rounded-xl border border-red-200">
                  {erroForm}
                </p>
              )}

              <button
                type="submit"
                disabled={salvando}
                className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-4 rounded-2xl shadow-lg flex items-center justify-center gap-2 transition"
              >
                <span>🔔</span>
                <span>
                  {salvando ? 'Salvando no Supabase...' : 'Publicar Alerta e Notificar'}
                </span>
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  )
}