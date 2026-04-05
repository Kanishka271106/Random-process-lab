/**
 * Advanced Random Process Lab v3.0
 * Units III, IV and V Technical Implementation
 */

class RandomProcessEngine {
    constructor() {
        this.sampleRate = 40; // Samples per second
        this.bufferSize = 160;
        this.time = 0;
        
        // State
        this.currentUnit = 3;
        this.isRealtime = true;
        
        // Buffers
        this.timeLabels = Array.from({length: this.bufferSize}, (_, i) => (i / this.sampleRate).toFixed(2));
        this.xBuffer = new Array(this.bufferSize).fill(0);
        this.yBuffer = new Array(this.bufferSize).fill(0);
        
        // Unit III: RTP
        this.telegraphState = 1;
        
        // Unit V: Filter State
        this.filterPrev = 0;
    }

    // --- Core Math Engine ---

    generateRTP(A, lambda, dt) {
        // Probability of switch in interval dt is lambda * dt
        if (Math.random() < lambda * dt) {
            this.telegraphState *= -1;
        }
        return this.telegraphState * A;
    }

    calculateACF(tau, unit, params) {
        tau = Math.abs(tau);
        switch(parseInt(unit)) {
            case 3: // RTP
                return Math.pow(params.A, 2) * Math.exp(-2 * params.lambda * tau);
            case 4: // Periodic + Decay (Unit IV Prop)
                return params.var * Math.exp(-0.5 * tau) * Math.cos(4 * Math.PI * tau) + (params.mean * params.mean);
            case 5: // Filtered White Noise Output ACF
                // For a 1st order LPF with impulse response h(t) = e^(-alpha t)
                // If input is unit white noise, output ACF is (1/2*alpha) * e^(-alpha|tau|)
                const alpha = 2 * Math.PI * params.filter;
                return (1 / (2 * alpha)) * Math.exp(-alpha * tau);
            default: return 0;
        }
    }

    calculatePSD(f, unit, params) {
        f = Math.abs(f);
        switch(parseInt(unit)) {
            case 3: // RTP Lorentzian
                const L = params.lambda;
                const A2 = Math.pow(params.A, 2);
                return A2 * (4 * L) / (Math.pow(2 * L, 2) + Math.pow(2 * Math.PI * f, 2));
            case 4: // Gaussian Distribution of Power
                return params.var * Math.exp(-Math.pow(f, 2) / 0.1);
            case 5: // Filtered Spectrum
                const fc = params.filter;
                const baseSxx = 0.5; // Input White Noise Spectrum (flat)
                const H_mag2 = 1 / (1 + Math.pow(f/fc, 2)); // Low Pass
                return baseSxx * H_mag2;
            default: return 0;
        }
    }

    applyFilter(input, cutoff, type) {
        const rc = 1 / (2 * Math.PI * cutoff);
        const dt = 1 / this.sampleRate;
        const alpha = dt / (rc + dt);
        
        let output;
        if (type === 'lowpass') {
            output = alpha * input + (1 - alpha) * this.filterPrev;
        } else {
            // Highpass
            const highpass = (1 - alpha) * (this.filterPrev + input - this.lastInput);
            output = highpass;
        }
        this.filterPrev = output;
        this.lastInput = input;
        return output;
    }

    step(params) {
        const dt = 1 / this.sampleRate;
        this.time += dt;

        let x, y;

        if (this.currentUnit === 3) {
            x = this.generateRTP(params.A, params.lambda, dt);
            y = 0;
        } else if (this.currentUnit === 4) {
            // Random Gaussian with mean/var
            const u1 = Math.random();
            const u2 = Math.random();
            const noise = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
            x = params.mean + noise * Math.sqrt(params.var);
            y = 0;
        } else if (this.currentUnit === 5) {
            // Filtered White Noise
            x = (Math.random() - 0.5) * 2;
            y = this.applyFilter(x, params.filter, params.filterType);
        }

        this.xBuffer.push(x);
        this.xBuffer.shift();
        this.yBuffer.push(y);
        this.yBuffer.shift();

        return { x, y };
    }
}

// --- UI Framework ---

document.addEventListener('DOMContentLoaded', () => {
    const engine = new RandomProcessEngine();
    let timeChart, corrChart, psdChart;
    
    // Elements
    const navItems = document.querySelectorAll('.nav-item');
    const unitParams = document.querySelectorAll('.unit-params');
    const displayA = document.getElementById('valA');
    const displayL = document.getElementById('valLambda');
    const displayM = document.getElementById('valMean');
    const displayV = document.getElementById('valVar');
    const displayF = document.getElementById('valFilter');

    const getParams = () => ({
        A: parseFloat(document.getElementById('paramA').value),
        lambda: parseFloat(document.getElementById('paramLambda').value),
        mean: parseFloat(document.getElementById('paramMean').value),
        var: parseFloat(document.getElementById('paramVar').value),
        filter: parseFloat(document.getElementById('paramFilter').value),
        filterType: document.getElementById('filterType').value
    });

    // --- Charting ---

    function initCharts() {
        const timeCtx = document.getElementById('timeChart').getContext('2d');
        const corrCtx = document.getElementById('corrChart').getContext('2d');
        const psdCtx = document.getElementById('psdChart').getContext('2d');

        const commonOptions = {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            elements: { point: { radius: 0 }, line: { borderWidth: 2 } },
            scales: {
                x: { grid: { color: 'rgba(255,255,255,0.03)' }, ticks: { color: '#64748b', font: { size: 10 } } },
                y: { grid: { color: 'rgba(255,255,255,0.03)' }, ticks: { color: '#64748b' } }
            },
            plugins: { legend: { display: false } }
        };

        timeChart = new Chart(timeCtx, {
            type: 'line',
            data: { labels: engine.timeLabels, datasets: [{ data: [], borderColor: '#8b5cf6', stepped: true }] },
            options: commonOptions
        });

        corrChart = new Chart(corrCtx, {
            type: 'line',
            data: { 
                labels: Array.from({length: 41}, (_, i) => (i - 20) / 10), 
                datasets: [{ data: [], borderColor: '#fbbf24', tension: 0.4 }] 
            },
            options: commonOptions
        });

        psdChart = new Chart(psdCtx, {
            type: 'line',
            data: { 
                labels: Array.from({length: 50}, (_, i) => i / 10), 
                datasets: [{ data: [], borderColor: '#10b981', tension: 0.4, fill: true, backgroundColor: 'rgba(16, 185, 129, 0.1)' }] 
            },
            options: commonOptions
        });
    }

    function updateContent(unit) {
        const config = {
            3: {
                title: 'Random Telegraph Process',
                desc: 'A binary switching process where state flips follow a Poisson distribution.',
                formula: '\\[ R_{XX}(\\tau) = A^2 e^{-2\\lambda |\\tau|} \\]',
                derivation: 'The probability of k switches in time τ is P(k, τ) = (λτ)ᵏ e⁻λτ / k!. Summing over even k minus odd k gives the correlation factor e⁻²λτ.',
                props: ['Symmetric: R(τ) = R(-τ)', 'Max at zero: R(0) = A²', 'Wide Sense Stationary']
            },
            4: {
                title: 'Auto-correlation Properties',
                desc: 'Exploring the fundamental bounds and symmetry of stationary processes.',
                formula: '\\[ |R_{XX}(\\tau)| \\le R_{XX}(0) \\]',
                derivation: 'Derived from Cauchy-Schwarz: E²[X(t)X(t+τ)] ≤ E[X²(t)]E[X²(t+τ)]. For stationary processes, both expectations equal R(0).',
                props: ['Even: R(τ) = R(-τ)', 'Power: R(0) = E[X²]', 'Periodic Process ↔ Periodic ACF']
            },
            5: {
                title: 'LTI System Response',
                desc: 'Mathematical relationship between input and output spectral densities.',
                formula: '\\[ S_{YY}(f) = S_{XX}(f) |H(f)|^2 \\]',
                derivation: 'Wiener-Khinchin theorem maps autocorrelation to PSD. The output Y calculation uses convolution Y = X * h, resulting in ACF convolution Ryy = Rxx * h(τ) * h(-τ).',
                props: ['Spectral Shaping', 'Low-Pass / High-Pass', 'Input/Output Correlation']
            }
        };

        const data = config[unit];
        document.getElementById('unitTitle').textContent = data.title;
        document.getElementById('unitDesc').textContent = data.desc;
        document.getElementById('formula').innerHTML = data.formula;
        document.getElementById('derivationText').textContent = data.derivation;
        
        const propList = document.getElementById('propList');
        propList.innerHTML = data.props.map(p => `<li class="check valid">${p}</li>`).join('');

        if (window.MathJax) MathJax.typesetPromise();
    }

    function loop() {
        if (engine.isRealtime) {
            const params = getParams();
            const { x, y } = engine.step(params);

            // Update Time Domain
            timeChart.data.datasets[0].data = engine.xBuffer;
            timeChart.data.datasets[0].stepped = (engine.currentUnit === 3);
            
            if (engine.currentUnit === 5) {
                if (timeChart.data.datasets.length === 1) {
                    timeChart.data.datasets.push({ data: [], borderColor: '#10b981', tension: 0.4 });
                }
                timeChart.data.datasets[1].data = engine.yBuffer;
            } else if (timeChart.data.datasets.length > 1) {
                timeChart.data.datasets.pop();
            }
            timeChart.update('none');

            // Update Correlation and PSD (Throttled)
            if (Date.now() % 5 === 0) {
                const tauValues = corrChart.data.labels;
                corrChart.data.datasets[0].data = tauValues.map(tau => engine.calculateACF(tau, engine.currentUnit, params));
                corrChart.update('none');

                const freqValues = psdChart.data.labels;
                psdChart.data.datasets[0].data = freqValues.map(f => engine.calculatePSD(f, engine.currentUnit, params));
                psdChart.update('none');

                // Update Stats
                const r0 = engine.calculateACF(0, engine.currentUnit, params);
                document.getElementById('statPower').textContent = r0.toFixed(2);
                document.getElementById('statCorrTime').textContent = (1 / (2 * (params.lambda || 1))).toFixed(2);
                document.getElementById('statMean').textContent = (engine.currentUnit === 4 ? params.mean : 0).toFixed(2);
            }
        }
        requestAnimationFrame(loop);
    }

    // --- Events ---

    navItems.forEach(item => {
        item.addEventListener('click', () => {
            navItems.forEach(i => i.classList.remove('active'));
            item.classList.add('active');
            
            const unit = item.dataset.unit;
            engine.currentUnit = parseInt(unit);
            
            unitParams.forEach(p => p.classList.add('hidden'));
            document.getElementById(`unit${unit}Params`).classList.remove('hidden');
            
            updateContent(unit);
        });
    });

    const syncSliders = () => {
        const p = getParams();
        displayA.textContent = p.A.toFixed(2);
        displayL.textContent = p.lambda.toFixed(2);
        displayM.textContent = p.mean.toFixed(2);
        displayV.textContent = p.var.toFixed(2);
        displayF.textContent = p.filter.toFixed(2);
    };

    document.querySelectorAll('input[type="range"]').forEach(i => i.addEventListener('input', syncSliders));
    
    document.getElementById('toggleRealtime').addEventListener('click', (e) => {
        engine.isRealtime = !engine.isRealtime;
        e.target.textContent = `Real-time: ${engine.isRealtime ? 'ON' : 'OFF'}`;
    });

    document.getElementById('resetSim').addEventListener('click', () => {
        engine.xBuffer.fill(0);
        engine.yBuffer.fill(0);
        const toast = document.getElementById('toast');
        toast.textContent = "Simulation Reset Successfully";
        toast.classList.remove('hidden');
        setTimeout(() => toast.classList.add('hidden'), 2000);
    });

    // Start
    initCharts();
    updateContent(3);
    loop();
});
