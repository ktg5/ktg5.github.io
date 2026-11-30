import { Howl } from "howler";


const catSources = {
    kai: {
        img: {
            0: (await import("../../img/cat/kai-0.png")).default,
            1: (await import("../../img/cat/kai-1.png")).default
        },
        prr: new Howl({
            src: (await import("../../sounds/patcat/kai-prr.ogg")).default,
            autoplay: false,
            loop: true
        })
    },
    peanut: {
        img: {
            0: (await import('../../img/cat/peanut-0.png')).default,
            1: (await import("../../img/cat/peanut-1.png")).default
        },
        prr: new Howl({
            src: (await import("../../sounds/patcat/peanut-prr.ogg")).default,
            autoplay: false,
            loop: true
        })
    }
}
type CatName = keyof typeof catSources;
let currentCat = catSources.peanut;


const container = document.querySelector('.appx-container') as HTMLElement;
const cat = container.querySelector('.cat') as HTMLImageElement;
const scoreCount = container.querySelector('.score .count') as HTMLElement;
const comboCount = container.querySelector('.combo .count') as HTMLElement;
const swapBtn = container.querySelector('.button.swap-cat') as HTMLDivElement;


const moveTimeoutMs = 300;
let score = 0;
let combo = 0;


let stopPrrTimeout: NodeJS.Timeout;
let prrVolumeInt: NodeJS.Timeout;

// change image depending on mouse enter & leave
cat.addEventListener('pointerenter', () => {
    cat.src = currentCat.img[1];
});
cat.addEventListener('pointerleave', () => {
    cat.src = currentCat.img[0];
    combo = 0;
    comboCount.textContent = '0';

    stopPrrTimeout = setTimeout(() => {
        prrVolumeInt = setInterval(() => {
            if (currentCat.prr.volume() <= 0) {
                clearInterval(prrVolumeInt);
                currentCat.prr.stop();
                currentCat.prr.pause();
                return;
            }
            else currentCat.prr.volume(Math.round((currentCat.prr.volume() - .1) * 10) / 10);
        }, 100);
    }, 1000);
});


// actual game stuff
let moveTimeout: Date = new Date(0);
['mousemove', 'touchmove'].forEach((ename) => {
    cat.addEventListener(ename, () => {
        // make sure we ain't spammin
        const currentTime = new Date();
        if (currentTime.getTime() >= (moveTimeout.getTime() + moveTimeoutMs)) moveTimeout = currentTime;
        else return;

        clearTimeout(stopPrrTimeout);
        clearInterval(prrVolumeInt);

        // sound
        currentCat.prr.volume(1);
        if (currentCat.prr.playing() !== true) currentCat.prr.play();

        // score counting
        score++;
        scoreCount.textContent = `${score}`;
        // combo counting
        combo++;
        comboCount.textContent = `${combo}`;
    });
});


// menus
/**
 * swaps to the next cat in line of the cat list
 */
function swapCat(force?: CatName) {
    let nextKey: CatName;
    let keys: string[],
        index: number;

    // get currentCat index within catSources
    if (force === undefined) {
        keys = Object.keys(catSources);
        console.log('keys', keys);
        index = keys.findIndex((key) => catSources[key as CatName] === currentCat);

        let nextIndex = index;
        if ((index + 1) > (keys.length - 1)) nextIndex = 0;
        else nextIndex++;
        console.log("nextIndex", nextIndex);

        nextKey = keys[nextIndex] as CatName;
        console.log("nextKey", nextKey);
    } else nextKey = force;

    // stop prrs from currentCat
    currentCat.prr.stop();

    // set new currentCat
    currentCat = catSources[nextKey];

    // change sources
    cat.src = currentCat.img[0];
}
swapBtn.addEventListener('pointerdown', () => swapCat());


// force cat on startup
swapCat("peanut");
