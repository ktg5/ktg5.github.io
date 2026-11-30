import { Howl } from "howler";
import Main, { demand } from "./main";
import Tile, { type TileKeys } from '../tiles';


export let appxRoot = '';


var appxDivs = {
    container: null as HTMLElement | null,
    app: null as HTMLElement | null,
    preview: null as HTMLElement | null,
    appxTile: null as HTMLElement | null,
    taskbar: null as HTMLElement | null,
    taskIcon: null as HTMLImageElement | null,
    taskTitle: null as HTMLElement | null,
    taskButtons: null as HTMLElement | null,
};


// check to see if cursor is over taskbar
function isOverTaskbar() {
    if (!appxDivs.taskbar) return;

    const { x, y } = window.mousePos || {};
    if (x === undefined || y === undefined) return false;

    const elem = document.elementFromPoint(x, y);
    return appxDivs.taskbar.contains(elem);
}

/**
 * find the `appx-preload` of a appx document and preload the detected inputs
 * @param doc the appx document parsed using `DOMParser().parseFromString()`
 */
function preloadAppx(doc: Document) {
    function preloadAsset(src: string, type: string) {
        return new Promise<any>(async (resolve, reject) => {
            switch (type) {
                case 'HTMLImageElement':
                    const img = new Image();
                    img.onload = resolve;
                    img.onerror = reject;
                    img.src = src;
                break;

                case 'HTMLAudioElement':
                    new Howl({
                        src: src,
                        preload: true,
                        autoplay: false,
                        onload: resolve
                    });
                break;

                case 'HTMLFontElement':
                    const font = new FontFace('', `url("${src}")`);
                    await font.load();
                    resolve(null);
                break;

                default:
                    alert(`error happened when trying to load a preload, check console. if you're a viewer, please just close the app.`)
                    reject(`unknown type: ${type}`);
                break;
            }
        });
    }


    return new Promise<Object[] | null>(async (resolve) => {
        const preloadDiv = doc.querySelector('appx-preload') as HTMLElement;
        if (!preloadDiv) return resolve(null);
        let elmnts = [];
        let promises = [];

        for (let i = 0; i < preloadDiv.children.length; i++) {
            const div = preloadDiv.children[i] as HTMLElement;
            if (div.getAttribute('src') === null) alert(`an appx preload element did not have the "src" attribute. fix it motherfucker.`);
            else {
                let data = {
                    src: div.getAttribute('src') as string,
                    type: div.constructor.name
                }
                elmnts.push(data);
                promises.push(preloadAsset(data.src, div.constructor.name));
            }
        }

        try {
            await Promise.all(promises);
        } catch (error) {
            const errTxt = 'preload assets failed when loading pointed doc';
            alert(`${errTxt} more in console`);
            console.error(doc);
            throw new Error(errTxt);
        }
        resolve(elmnts);
    });
}


type Tile = {
    logoPrevSize?: string,
    title?: string,
    icon: string,
    src: string,
    logo?: string,
    /**
     * setting this to `true` will make the appx render in a iframe and in return, loss to direct access
     * of somethings on the main site easily but allowing other sites to load. recommended if the page
     * you're trying to make an appx wasn't developed for the site.
     */
    iframe?: boolean,
    /**
     * only used in vite dev server lel
     */
    root?: string,
}


export class Appx {
    private elmnt: HTMLElement | undefined;
    data: Tile | undefined;
    private taskbarTimeout: NodeJS.Timeout | undefined;
    private taskbarLock: boolean = false;
    // @ts-ignore
    private taskbarLockTimeout: NodeJS.Timeout | undefined;
    private previewLoading = new Main.LoadingDiv(appxDivs.preview as HTMLElement, { hidden: true });


    async toggleTaskbar (stat: boolean) {
        // added this here cuz in case of possible multi-tasking xdd
        // has to edited a bit tho if i were to do that
        //
        // and i ain't ever doing it i hope
        if (this.taskbarLock === false) {
            let toggle = () => {
                this.taskbarLock = true;
                this.taskbarLockTimeout = setTimeout(() => {
                    this.taskbarLock = false;
                }, 500);
            }

            if (this.taskbarTimeout !== undefined) clearTimeout(this.taskbarTimeout);

            if (stat === true) {
                if (!appxDivs.taskbar) return;

                toggle();
                appxDivs.taskbar.setAttribute('data-toggle', '');

                // if appx is a iframe, auto hide after a bit
                if (this.data?.iframe === true) this.taskbarTimeout = setTimeout(() => this.toggleTaskbar(false), 3000);

                if (Main.mobileMode()) document.querySelector(`[data-notif="titlebar"]`)?.setAttribute('data-hide', '');

                // hide titlebar hint on hover
                let hintsData = Main.getHintsData();
                let hintName = 'titlebar';
                if (hintsData[hintName] === false) {
                    Main.toggleHint(hintName, false);
                    hintsData[hintName] = true;
                    Main.saveToHints(hintsData);
                }
            } else if (stat === false) {
                if (!isOverTaskbar()) {
                    setTimeout(() => {
                        if (
                            !isOverTaskbar()
                            && appxDivs.taskbar
                        ) appxDivs.taskbar.removeAttribute('data-toggle');
                    }, 1000);
                }
            }
        }
    }


    constructor (elmnt: HTMLElement) {
        // check if elmnt is a item
        if (!elmnt) {
            let txt = 'Appx: bruv, you need a elmnt to pass thru!';
            console.error(txt);
            alert(txt);
        }
        if (!elmnt.classList.contains('item')) {
            let txt = 'Appx: elmnt is not a .item, can\'t animate correctly!';
            console.error(txt);
            alert(txt);
        }
        // check if the elmnt contains a "data-item-id" & if it's in the tiles list
        const elmntID = elmnt.getAttribute('data-item-id');
        if (!elmntID) {
            let txt = 'Appx: this elmnt does not have a "data-item-id"!';
            console.error(txt);
            alert(txt);
        }
        let tile: Tile | undefined;
        if (elmntID) {
            for (const key in Tile.tiles) {
                if (Object.prototype.hasOwnProperty.call(Tile.tiles, key)) {
                    const tileKey = key as TileKeys;
                    if (tileKey === elmntID) {
                        tile = Tile.tiles[tileKey];
                    }
                }
            }
        }


        this.elmnt = elmnt;
        if (tile) {
            this.data = tile;
            let hintsData = Main.getHintsData();


            // use appx root only if in dev mode
            //
            // bfprofeditor is becoming a good example of something that feels seperate than
            // the whole site and also works by just going to it's actual url.
            if (import.meta.env.DEV) {
                if (tile.root !== undefined) appxRoot = tile.root;
            } else tile.root = undefined;


            Main.denyMouse(true);
            const animationMs = 800;
            // animation for tiles
            (document.querySelector('.topbar .topbar-title') as HTMLElement).style.animation = `${animationMs / 1000}s linear fadeOut`;
            (document.querySelector('.groups') as HTMLElement).style.animation = `${animationMs / 1000}s linear tiles-out`;


            // copy tile clicked
            const appxItem = elmnt.cloneNode() as HTMLElement;
            appxItem.innerHTML = elmnt.innerHTML;

            // set data into appx-container
            Main.setLiveTiles(true);
            const appxLogo = tile.logo ? tile.logo : (appxItem.querySelector('.item-logo img') as HTMLImageElement).src;

            // set search param in url
            const url = new URL(window.location.toString());
            url.searchParams.set('appx', elmntID as string);
            Main.pushHistory(url);


            // get tile size & pos & set to appx container
            elmnt.style.opacity = "0";

            if (appxDivs.container) {
                appxDivs.container.style.setProperty('--appx-color', `${appxItem.style.backgroundColor}`);

                appxDivs.container.style.setProperty('--og-x', `${elmnt.getBoundingClientRect().x}px`);
                appxDivs.container.style.setProperty('--og-y', `${elmnt.getBoundingClientRect().y}px`);
                appxDivs.container.style.setProperty('--og-width', `${elmnt.getBoundingClientRect().width}px`);
                appxDivs.container.style.setProperty('--og-height', `${elmnt.getBoundingClientRect().height}px`);
                appxDivs.container.style.animation = `${animationMs / 1000}s cubic-bezier(0, 0, 0.35, 1) tile-flip`;
                appxDivs.container.removeAttribute('data-hide');
            }
            if (appxDivs.appxTile) {
                appxDivs.appxTile.appendChild(appxItem);
                appxDivs.appxTile.style.animation = `${animationMs / 1000}s linear tile-flip-sub2`;
            }
            if (appxDivs.preview) {
                const previewLogo = appxDivs.preview.querySelector('.item-logo img') as HTMLImageElement;
                previewLogo.src = appxLogo;
                if (previewLogo.parentElement) previewLogo.parentElement.style.height = tile.logoPrevSize ? tile.logoPrevSize : '20%';

                appxDivs.preview.style.animation = `${animationMs / 1000}s linear tile-flip-sub1`;
            }
            if (appxDivs.taskbar) {
                appxDivs.taskbar.style.animation = `${animationMs / 1000}s linear tile-flip-sub1`;
            }
            if (appxDivs.taskIcon) {
                appxDivs.taskIcon.src = appxLogo;
            }
            if (appxDivs.taskTitle) {
                appxDivs.taskTitle.innerHTML = tile.title ? tile.title : ((appxItem.querySelector('.item-title') as HTMLElement).textContent as string);
            }

            // make mobile buttons disappear
            Main.toggleMobileButtons(false);

            // during animation
            let fakeTileCheck = setInterval(() => {
                if (
                    !appxDivs.container
                    || !Main.bigTileSize
                ) return;

                // scale fake item to the current width & height of the appx container
                appxItem.style.transform = `scale(
                    ${appxDivs.container.getBoundingClientRect().width / Main.bigTileSize},
                    ${appxDivs.container.getBoundingClientRect().height / Main.bigTileSize}
                )`;
            });

            // i could give a single less damn about these timeout thingys
            setTimeout(() => {
                (document.querySelectorAll('.group-container .title') as NodeListOf<HTMLElement>).forEach(subelmnt => {
                    subelmnt.style.animation = ".5s linear fadeIn";
                    subelmnt.style.opacity = '0';
                });

                (document.querySelector('.topbar .topbar-title') as HTMLElement).style.opacity = '0';
            }, ((animationMs / 1000) / 2) - 15);
            setTimeout(() => {
                clearInterval(fakeTileCheck);

                (document.querySelectorAll('.group-container .group') as NodeListOf<HTMLElement>).forEach(subelmnt => {
                    subelmnt.style.opacity = '0';
                });

                const startContainer = document.querySelector('#start-container') as HTMLElement;
                (startContainer.querySelector('.groups-container') as HTMLElement).style.animation = `none`;
                startContainer.style.display = "none";

                this.previewLoading.show();

                (document.querySelector('.groups') as HTMLElement).style.animation = '';

                (document.querySelector<HTMLElement>('.topbar .topbar-title') as HTMLElement).style.animation = '.5s linear fadeIn';

                Main.denyMouse(false);

                if (
                    !Main.mobileMode()
                    && hintsData.titlebar !== true
                ) Main.toggleHint('titlebar');


                const displayAppx = () => {
                    if (!appxDivs.app) return console.error(`couldn't find app element!!`);

                    appxDivs.app.style.display = 'block';
                    this.previewLoading.kill();

                    // else make the taskbar disappear after a second
                    if (isOverTaskbar() != true) this.toggleTaskbar(false);
                }

                if (tile.iframe === true) {
                    if (!appxDivs.app) return console.error(`couldn't find app element!!`);

                    appxDivs.app.insertAdjacentHTML('afterbegin', `
<iframe src="${tile.src}"
style="
border: none;
width: 100%;
height: 100%;
"
></iframe>
                    `);

                    displayAppx();
                } else {
                    demand(tile.src, {
                        headers: {
                            "appx": "true"
                        }
                    }).then(async rawData => {
                        if (!appxDivs.app) return console.error(`couldn't find app element!!`);

                        const parser = new DOMParser;
                        const appxDoc = parser.parseFromString(await rawData.text(), 'text/html');

                        await preloadAppx(appxDoc);
                        appxDoc.querySelector('appx-preload')?.remove();

                        // build mainline appx
                        const appxHead = document.createElement('div');
                        appxHead.classList.add('appx-head');
                        const appxBody = document.createElement('div');
                        appxBody.classList.add('appx-body');
                        appxDivs.app?.appendChild(appxHead);
                        appxDivs.app?.appendChild(appxBody);


                        // insert
                        const insertToAppx = (elmnt: HTMLElement) => {
                            switch (elmnt.tagName) {
                                case 'LINK':
                                case 'SCRIPT':
                                    appxHead.insertAdjacentElement('beforeend', elmnt);
                                break;

                                case 'META':
                                case 'TITLE':
                                break;

                                default:
                                    appxBody.insertAdjacentElement('beforeend', elmnt);
                                break;
                            }
                        };
                        let insertElmnts = [
                            ...appxDoc.head.childNodes,
                            ...appxDoc.body.childNodes
                        ];
                        insertElmnts.forEach((elmnt: ChildNode | HTMLElement) => {
                            if (elmnt instanceof HTMLElement) insertToAppx(elmnt as HTMLElement);
                        });


                        // repair links
                        let fetchPromisesStrings: string[] = [];
                        // js/ts
                        appxHead.querySelectorAll<HTMLScriptElement>('script').forEach(async (elmnt) => {
                            if (!elmnt) return;
                            if (elmnt.src.endsWith('@vite/client')) return elmnt.remove();
                            if (elmnt.hasAttribute('repaired')) return;
                            if (elmnt.parentNode === null) return console.error('one of the script elements doesn\'t have a parentNode?...');

                            const newElmnt = document.createElement('script');
                            let newSrc = `${elmnt.src}?t=${Date.now()}`;
                            if (tile.root) newSrc = `${tile.root}/${newSrc.replace(`${location.origin}/`, '')}`;
                            fetchPromisesStrings.push(newSrc);
                            newElmnt.src = newSrc;
                            newElmnt.innerHTML = elmnt.innerHTML;
                            newElmnt.type = 'module';
                            newElmnt.setAttribute('repaired', '');
                            elmnt.parentNode.insertBefore(newElmnt, elmnt);
                            elmnt.remove();
                        });

                        // links
                        appxHead.querySelectorAll<HTMLLinkElement>('link').forEach(async (elmnt) => {
                            if (!elmnt) return;
                            if (
                                !elmnt.href
                                || elmnt.href === ''
                            ) return;
                            if (elmnt.hasAttribute('repaired')) return;
                            if (elmnt.parentNode === null) return console.error('one of the script elements doesn\'t have a parentNode?...');

                            const newElmnt = document.createElement('link');
                            let newHref = `${elmnt.href}?t=${Date.now()}`;
                            if (tile.root) {
                                newHref = `${tile.root}/${newHref.replace(`${location.origin}/`, '')}`;
                            }
                            fetchPromisesStrings.push(newHref);
                            newElmnt.href = newHref;
                            newElmnt.rel = elmnt.rel;
                            newElmnt.type = elmnt.type;
                            newElmnt.setAttribute('repaired', '');
                            elmnt.parentNode.insertBefore(newElmnt, elmnt);
                            elmnt.remove();
                        });

                        // fetch all before sending events
                        let fetchPromises: Promise<Response>[] = [];
                        fetchPromisesStrings.forEach((string) => fetchPromises.push(demand(string)));
                        await Promise.all(fetchPromises);


                        setTimeout(() => {
                            console.log(appxBody);
                            appxBody.querySelectorAll('.scroll-wrapper').forEach(elmnt => {
                                console.log(Main.makeScrollbar(elmnt as HTMLElement));
                            });

                            window.dispatchEvent(new Event("load"));
                            document.dispatchEvent(new Event("DOMContentLoaded"));
                        }, 50);

                        if (
                            appxDivs.app
                            && appxDivs.app.getAttribute('src') != 'about:blank'
                        ) displayAppx();
                    });
                }
            }, animationMs);

            // set click event on buttons
            (document.querySelector('[data-mobbut="main"]') as HTMLElement).addEventListener('click', this.closeButton);
            (document.querySelector('.button[data-button="close"]') as HTMLElement).addEventListener('click', this.closeButton);
            if (appxDivs.app) appxDivs.app.addEventListener('mousemove', () => {
                this.toggleTaskbar(false);
            });
            if (appxDivs.taskbar) (appxDivs.taskbar.querySelector('.detector') as HTMLElement).addEventListener('mouseenter', () => {
                this.toggleTaskbar(true);
            });
        } else {
            const txt = `appx.ts: no 'tile' for "${elmntID}"`;
            alert(txt);
            throw new Error(txt);
        }
    }


    closeButton = () => { this.kill(); }

    async kill () {
        const animationMs = 250;
        Main.denyMouse(true);

        if (appxDivs.taskbar) appxDivs.taskbar.removeAttribute('data-toggle');

        appxRoot = '';

        // remove search param in url
        const url = new URL(window.location.toString());
        url.searchParams.delete('appx');
        Main.pushHistory(url);

        // play animation
        if (appxDivs.container) appxDivs.container.style.animation = `${animationMs / 1000}s cubic-bezier(0, 0, 0.25, 1) jump-out`;
        setTimeout(() => {
            if (appxDivs.container) appxDivs.container.setAttribute('data-hide', '');
        }, animationMs - 15);

        setTimeout(() => {

            // clear everything from appx-container
            if (appxDivs.taskIcon) appxDivs.taskIcon.src = '';
            if (appxDivs.taskTitle) appxDivs.taskTitle.innerHTML = '';
            if (appxDivs.taskButtons) appxDivs.taskButtons.removeEventListener('click', this.closeButton);
            (appxDivs.preview?.querySelector('#appx-preview .item-logo img') as HTMLImageElement).src = '';
            if (appxDivs.app) {
                appxDivs.app.innerHTML = '';
                appxDivs.app.style.display = '';
            }
            if (appxDivs.appxTile) {
                appxDivs.appxTile.innerHTML = '';
                appxDivs.appxTile.style.display = '';
                appxDivs.appxTile.innerHTML = '';
            }

            // show stuff
            if (this.elmnt) this.elmnt.style.opacity = '';
            setTimeout(() => {
                (document.querySelector('#start-container') as HTMLElement).style.display = '';
                (document.querySelector('.topbar') as HTMLElement).style.animation = 'none';
                (document.querySelector('.groups') as HTMLElement).style.animation = `${(animationMs / 1000) * 2}s cubic-bezier(0, 0, 0.15, 1) light-slide-in`;

                // more animation
                (document.querySelector('.topbar .topbar-title') as HTMLElement).style.opacity = '';
                const groupDivs = document.querySelectorAll('.group-container .group');
                for (let i = 0; i < groupDivs.length; i++) {
                    const subelmnt = groupDivs[i] as HTMLElement;
                    let delay = 0;
                    if (i != 0) delay = .05 * i;

                    subelmnt.style.animation = `${animationMs / 1000}s cubic-bezier(0, 0, 0.15, 1) ${delay}s jump-in`;
                    setTimeout(() => {
                        subelmnt.style.opacity = "";
                    }, animationMs);
                }

                Main.clearTileScroll();

                setTimeout(() => {
                    Main.setLiveTiles(false);
                    Main.denyMouse(false);

                    (document.querySelectorAll('.group-container .title') as NodeListOf<HTMLElement>).forEach(subelmnt => {
                        subelmnt.style.opacity = '';
                    });

                    if (appxDivs.taskbar) appxDivs.taskbar.setAttribute('data-toggle', '')
                }, 500);
            }, animationMs - 150);

        }, animationMs);
    }
}


window.addEventListener('load', async () => {
    appxDivs.container = document.querySelector('#appx-container') as HTMLElement;
    if (appxDivs.container) {
        appxDivs.app = appxDivs.container.querySelector('#appx') as HTMLElement;
        appxDivs.preview = appxDivs.container.querySelector('#appx-preview') as HTMLElement;
        appxDivs.appxTile = appxDivs.container.querySelector('#appx-tile') as HTMLElement;
    }
    appxDivs.taskbar = document.querySelector('#appx-taskbar') as HTMLElement;
    appxDivs.taskIcon = appxDivs.taskbar.querySelector('.icon img') as HTMLImageElement;
    appxDivs.taskTitle = appxDivs.taskbar.querySelector('.title') as HTMLElement;
    appxDivs.taskButtons = appxDivs.taskbar.querySelector('.buttons') as HTMLElement;
});
