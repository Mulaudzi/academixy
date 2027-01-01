<?php
declare(strict_types=1);

final class ModuleScanner
{
    /** Only an explicit clean verdict from local clamd allows storage. */
    public static function verify(string $path): void
    {
        // Local Windows fixtures keep PHP process creation and outbound sockets disabled.
        $queue=getenv('ACADEMIXY_LOCAL_SCAN_QUEUE');
        if (PHP_OS_FAMILY==='Windows' && getenv('APP_ENV')==='local' && $queue) {
            self::verifyWindows($path,$queue);
            return;
        }
        $socket=function_exists('stream_socket_client')
            ? @stream_socket_client('unix:///run/clamav/clamd.ctl',$errno,$error,2) : false;
        if (!$socket) throw new DomainException('Scanning unavailable. No file saved.',503);
        stream_set_timeout($socket,30);
        $file=fopen($path,'rb');
        try {
            $send=static function(string $chunk) use ($socket): void {
                while ($chunk!=='') {
                    $sent=@fwrite($socket,$chunk);
                    if (!$sent) throw new DomainException('Scan interrupted. Retry later.',503);
                    $chunk=substr($chunk,$sent);
                }
            };
            $send("zINSTREAM\0");
            while (!feof($file)) {
                $part=fread($file,65536);
                if ($part===false) throw new DomainException('Could not read upload.',422);
                if ($part!=='') $send(pack('N',strlen($part)).$part);
            }
            $send(pack('N',0));
            $reply='';
            while (strlen($reply)<4096) {
                $byte=fread($socket,1);
                if ($byte===false || $byte==='') throw new DomainException('Scan incomplete.',503);
                if ($byte==="\0") break;
                $reply.=$byte;
            }
            if ($reply==='stream: OK') return;
            throw new DomainException('File did not pass scanning.',422);
        } finally {
            fclose($file);
            fclose($socket);
        }
    }

    private static function verifyWindows(string $path,string $queue): void
    {
        $job=$queue.DIRECTORY_SEPARATOR.bin2hex(random_bytes(16));
        if (!is_dir($queue) || !mkdir($job,0700)) throw new DomainException('Scanner unavailable.',503);
        try {
            $digest=hash_file('sha256',$path);
            if (!$digest || !copy($path,$job.'/payload') || !touch($job.'/ready'))
                throw new DomainException('Could not submit scan.',503);
            $end=microtime(true)+25;
            while (microtime(true)<$end) {
                if (is_file($job.'/result')) {
                    $result=file_get_contents($job.'/result');
                    if ($result==='clean '.$digest && hash_file('sha256',$path)===$digest) return;
                    if ($result==='blocked') throw new DomainException('File did not pass scanning.',422);
                    break;
                }
                usleep(50000);
            }
            throw new DomainException('Scan unavailable. No file saved.',503);
        } finally {
            foreach (['ready','result','payload'] as $name) if (is_file($job.'/'.$name)) @unlink($job.'/'.$name);
            @rmdir($job);
        }
    }
}
