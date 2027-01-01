<?php
declare(strict_types=1);

/**
 * Institutional billing boundary. Only an SMS Portal adapter can supply truth.
 * Transport implementations must verify server replies and independently validate
 * current school membership, owner consent and purchase authority at settlement.
 * All mutations use the same provider idempotency key on retry.
 */
interface SchoolCreditGateway
{
    public function wallet(array $buyer): array;
    public function accept(array $buyer,string $review): void;
    public function quote(array $buyer,string $key,string $purpose,int $quantity): array;
    public function checkout(array $buyer,string $key,string $quote): array;
    public function status(array $buyer,string $key): array;
    public function cancel(array $buyer,string $key): array;
}

/** Supplied by the reviewed adapter, never by an order response or browser.
 * Returns a pinned origin and path ending in a slash. The session is one opaque segment. */
interface SchoolHostedCreditGateway extends SchoolCreditGateway
{
    public function hostedCheckoutBase(): string;
}

/** A current owner can check an already opened school checkout after
 * a buyer leaves. The Portal verifies the owner and binds its reply to the
 * original order. No payment session or capture capability may be returned. */
interface SchoolCreditHistory
{
    public function inspectOrder(array $owner,string $key):array;
}

/**
 * Optional read-only estimates for external drafts. No recipient address, body, balance,
 * payment authority or wallet identifier ever enters the school message composer.
 * An adapter must decline estimates if its tariff cannot price the supplied measurements.
 */
interface SchoolDeliveryEstimates
{
    public function estimate(array $measurement):?array;
}

final class SchoolCreditSource
{
    private static ?SchoolHostedCreditGateway $provider=null;

    /** A trusted server bootstrap may install the reviewed school adapter once.
     * A client request, database setting or environment URL cannot select a payment provider. */
    public static function register(SchoolHostedCreditGateway $provider):void
    {
        if (self::$provider!==null) throw new LogicException('A school billing provider is already registered.');
        self::$provider=$provider;
    }

    public static function gateway(): ?SchoolHostedCreditGateway
    {
        return self::$provider;
    }
}
