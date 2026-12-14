export class HandlesConfiguration {
    enabled: boolean = true;
    maxClaimed: number = 3;
    minClaimLength: number = 3;
    maxPendingTrades: number = 5;
    reserved: string[] = ["admin", "administrator", "staff", "support", "official", "system", "gacord", "discord", "moderator", "everyone", "here"];
}
