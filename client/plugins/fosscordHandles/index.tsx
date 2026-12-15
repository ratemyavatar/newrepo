import definePlugin from "@utils/types";

import { FosscordAuthor } from "../fosscordCore/shared";
import { HandlesPanel, WalletButtons } from "./HandlesPanel";

export default definePlugin({
    name: "FosscordHandles",
    description: "Turns Connections into Handles: attach crypto wallets, then claim, buy, sell, swap and switch handles",
    authors: [FosscordAuthor],
    required: true,

    walletButtons(innerClassName?: string) {
        return <WalletButtons innerClassName={innerClassName} />;
    },

    panel() {
        return <HandlesPanel />;
    },

    patches: [
        {
            find: ".CONNECTIONS_ADD_CONNECTIONS_SETTING,{Component:",
            replacement: [
                {
                    match: /className:(\i\.\i),children:\[\i\.map\(\i=>null!=\i&&\(0,\i\.jsx\)\(\i\.\i,\{application:\i,innerClassName:(\i\.\i)\},\i\.id\)\),\i\.map\(.{0,200}?USER_SETTINGS_CONNECTIONS\},\i\.type\)\)\]/,
                    replace: "className:$1,children:$self.walletButtons($2)",
                },
                {
                    match: /(CONNECTIONS_ADD_CONNECTIONS_SETTING,\{Component:function\(\)\{return\(0,\i\.jsx\)\(\i\.\i,\{label:)\i\.intl\.string\(\i\.t\["t\+aGse"\]\)/,
                    replace: '$1"Add a wallet"',
                },
                {
                    match: /(CONNECTIONS_CONNECTED_ACCOUNTS_SETTING,\{Component:function\(\)\{)/,
                    replace: "$1return $self.panel();",
                },
                {
                    match: /(CONNECTIONS_CATEGORY,\{useTitle:\(\)=>)\i\.intl\.string\(\i\.t\["3fe7U5"\]\),useSubtitle:\(\)=>\i\.intl\.string\(\i\.t\.U22vw6\)/,
                    replace: '$1"Handles",useSubtitle:()=>"Add your crypto wallets, then claim, buy, sell and swap handles. The handle you use is your username."',
                },
                {
                    match: /(CONNECTED_APPS_PANEL,\{useTitle:\(\)=>)\i\.intl\.string\(\i\.t\.lrVuZO\)/,
                    replace: '$1"Handles"',
                },
                {
                    match: /(CONNECTED_APPS_SIDEBAR_ITEM,\{useTitle:\(\)=>)\i\.intl\.string\(\i\.t\.lrVuZO\)/,
                    replace: '$1"Handles"',
                },
            ],
        },
        {
            find: 'location:"Integration Settings"',
            replacement: {
                match: /showTwitchCard:(\i)>0\|\|!\i&&\i,showYoutubeCard:(\i)>0\|\|!\i&&\i/,
                replace: "showTwitchCard:$1>0,showYoutubeCard:$2>0",
            },
        },
    ],
});
