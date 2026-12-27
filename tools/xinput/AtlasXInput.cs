// AtlasXInput — ajudante minimo de leitura de controle por XInput
// para o Atlas do Exilado (0.33.0).
//
// Por que ele existe: a Gamepad API do Chromium so entrega o
// controle para janelas que ja tiveram foco; com o jogo em tela
// cheia na frente, nenhuma janela do Atlas enxerga o controle.
// XInput e a API do Windows para controles Xbox/compatíveis e
// funciona em qualquer processo, sem janela e sem foco.
//
// Protocolo: uma linha JSON por evento no stdout.
//   {"e":"pronto","dll":"xinput1_4"}      ao iniciar
//   {"e":"controle","ok":true|false}        conectou/desconectou
//   {"e":"botao","b":"l3"}                  borda de subida de um botao
//   {"e":"botao","b":"dpad-baixo","repete":true}  repeticao ao segurar o direcional
//   {"e":"eixo","y":0.83}                   analogico direito inclinado (y>0 = para baixo)
// Termina quando o stdin fecha (o processo principal encerra).
//
// Compilar (csc do .NET Framework, ja vem com o Windows):
//   C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /target:exe /optimize /out:AtlasXInput.exe AtlasXInput.cs
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

class AtlasXInput
{
    [StructLayout(LayoutKind.Sequential)]
    struct Gamepad
    {
        public ushort wButtons;
        public byte bLeftTrigger;
        public byte bRightTrigger;
        public short sThumbLX;
        public short sThumbLY;
        public short sThumbRX;
        public short sThumbRY;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct State
    {
        public uint dwPacketNumber;
        public Gamepad gamepad;
    }

    [DllImport("xinput1_4.dll", EntryPoint = "XInputGetState")]
    static extern uint GetState14(int indice, ref State estado);

    [DllImport("xinput9_1_0.dll", EntryPoint = "XInputGetState")]
    static extern uint GetState910(int indice, ref State estado);

    const uint SUCESSO = 0;
    static bool usar910 = false;

    static uint LerEstado(int indice, ref State estado)
    {
        if (!usar910)
        {
            try { return GetState14(indice, ref estado); }
            catch (DllNotFoundException) { usar910 = true; }
            catch (EntryPointNotFoundException) { usar910 = true; }
        }
        return GetState910(indice, ref estado);
    }

    static void Emitir(string linha)
    {
        Console.Out.WriteLine(linha);
        Console.Out.Flush();
    }

    // Bit do botao -> nome do evento (posicoes do XInput; o L3 e o
    // clique do analogico esquerdo, bit 0x0040).
    static readonly ushort[] Bits = {
        0x0001, 0x0002, 0x0004, 0x0008, 0x0010, 0x0020,
        0x0040, 0x0080, 0x0100, 0x0200, 0x1000, 0x2000, 0x4000, 0x8000
    };
    static readonly string[] Nomes = {
        "dpad-cima", "dpad-baixo", "dpad-esq", "dpad-dir", "start", "back",
        "l3", "r3", "lb", "rb", "a", "b", "x", "y"
    };

    static volatile bool rodando = true;

    static void Main()
    {
        // Encerra quando o processo principal fechar o stdin.
        Thread vigia = new Thread(() =>
        {
            try { while (Console.In.ReadLine() != null) { } } catch { }
            rodando = false;
        });
        vigia.IsBackground = true;
        vigia.Start();

        Emitir("{\"e\":\"pronto\",\"dll\":\"" + "xinput" + "\"}");

        bool conectado = false;
        ushort anterior = 0;
        long dpadDesde = 0;      // quando o dpad atual foi apertado
        long dpadUltimoRepete = 0;
        long eixoUltimo = 0;

        while (rodando)
        {
            State st = new State();
            bool ok = false;
            for (int i = 0; i < 4; i++)
            {
                if (LerEstado(i, ref st) == SUCESSO) { ok = true; break; }
            }
            long agora = DateTime.UtcNow.Ticks / TimeSpan.TicksPerMillisecond;

            if (ok != conectado)
            {
                conectado = ok;
                anterior = 0;
                Emitir("{\"e\":\"controle\",\"ok\":" + (ok ? "true" : "false") + "}");
            }

            if (ok)
            {
                ushort atual = st.gamepad.wButtons;
                ushort subiu = (ushort)(atual & ~anterior);
                for (int k = 0; k < Bits.Length; k++)
                {
                    if ((subiu & Bits[k]) != 0)
                    {
                        Emitir("{\"e\":\"botao\",\"b\":\"" + Nomes[k] + "\"}");
                        if (Bits[k] == 0x0001 || Bits[k] == 0x0002) { dpadDesde = agora; dpadUltimoRepete = agora; }
                    }
                }
                // Segurar o direcional continua rolando (repete
                // depois de 350ms, a cada 110ms).
                ushort dpad = (ushort)(atual & 0x0003);
                if (dpad != 0 && dpadDesde > 0 && agora - dpadDesde > 350 && agora - dpadUltimoRepete > 110)
                {
                    dpadUltimoRepete = agora;
                    if ((dpad & 0x0001) != 0) Emitir("{\"e\":\"botao\",\"b\":\"dpad-cima\",\"repete\":true}");
                    if ((dpad & 0x0002) != 0) Emitir("{\"e\":\"botao\",\"b\":\"dpad-baixo\",\"repete\":true}");
                }
                if (dpad == 0) dpadDesde = 0;

                // Analogico direito: y positivo = inclinado para
                // baixo (rolar para baixo). Zona morta 0.35, igual
                // a da rolagem pela Gamepad API no painel.
                double ry = st.gamepad.sThumbRY / 32767.0;
                double y = -ry;
                if (Math.Abs(y) > 0.35 && agora - eixoUltimo >= 50)
                {
                    eixoUltimo = agora;
                    Emitir("{\"e\":\"eixo\",\"y\":" + y.ToString("0.00", System.Globalization.CultureInfo.InvariantCulture) + "}");
                }
                anterior = atual;
            }
            Thread.Sleep(25);
        }
    }
}
