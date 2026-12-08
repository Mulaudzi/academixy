<?php
declare(strict_types=1);

final class RosterWorker
{
    private const MAX_OUTPUT = 36 * 1024 * 1024;

    public static function execute(string $name, array $args, array $env, int $timeout, string $unavailable, string $invalid): array
    {
        $worker = (string)getenv($name);
        $pin = (string)getenv($name.'_SHA256');
        if ($worker === '' || realpath($worker) !== $worker || !is_executable($worker) || !is_file($worker)
            || !preg_match('/^[a-f0-9]{64}$/D',$pin) || !hash_equals($pin,hash_file('sha256',$worker))) {
            throw new DomainException($unavailable,503);
        }
        $null = PHP_OS_FAMILY === 'Windows' ? 'NUL' : '/dev/null';
        $process = proc_open([$worker,...$args],[['file',$null,'r'],['pipe','w'],['file',$null,'a']],$pipes,null,$env);
        if (!is_resource($process)) throw new DomainException($unavailable,503);
        $stdout = $pipes[1];
        stream_set_blocking($stdout,false);
        $result = '';
        $deadline = microtime(true) + $timeout;
        try {
            do {
                $result .= stream_get_contents($stdout,65536);
                if (strlen($result) > self::MAX_OUTPUT || microtime(true) > $deadline) {
                    throw new DomainException('The roster exceeded processing limits.',422);
                }
                if (!feof($stdout)) usleep(15000);
            } while (!feof($stdout));
            $status = proc_get_status($process);
            while ($status['running'] && microtime(true) < $deadline) {
                usleep(15000);
                $status = proc_get_status($process);
            }
        } finally {
            fclose($stdout);
            if (!isset($status) || $status['running']) proc_terminate($process);
            proc_close($process);
        }
        if ($status['running'] || $status['exitcode'] !== 0) throw new DomainException($invalid,422);
        $data = json_decode($result,true,48);
        if (!is_array($data)) throw new DomainException($invalid,422);
        return $data;
    }
}
