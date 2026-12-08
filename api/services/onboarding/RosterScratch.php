<?php
declare(strict_types=1);

final class RosterScratch
{
    public const LIMIT = 12 * 1024 * 1024;
    private const PREFIX = 'acxroster-';
    private const TTL = 900;

    public function __construct(private string $root)
    {
        $resolved = realpath($root);
        $web = realpath(__DIR__.'/../../..');
        if ($root === '' || $resolved === false || $resolved !== $root || !is_dir($root) || is_link($root)
            || !$web || $root === $web || str_starts_with($root, $web.DIRECTORY_SEPARATOR)
            || (PHP_OS_FAMILY !== 'Windows' && (fileperms($root) & 0077) !== 0)) {
            throw new RuntimeException('Private roster scratch storage is unavailable.');
        }
    }

    public static function fromEnvironment(): self
    {
        return new self((string)getenv('ROSTER_IMPORT_TMP_DIR'));
    }

    public function withFile($input, callable $process)
    {
        $path = $this->root.DIRECTORY_SEPARATOR.self::PREFIX.bin2hex(random_bytes(16));
        $lockPath = $path.'.lock';
        $lock = fopen($lockPath, 'x+b');
        if (!$lock) throw new RuntimeException('Could not create roster scratch lock.');
        $file = null;
        try {
            if (!chmod($lockPath, 0600) || !flock($lock, LOCK_EX)) {
                throw new RuntimeException('Could not protect roster scratch.');
            }
            $file = fopen($path, 'x+b');
            if (!$file || !chmod($path, 0600)) throw new RuntimeException('Could not create private roster scratch.');
            $length = stream_copy_to_stream($input, $file, self::LIMIT + 1);
            if (!is_int($length) || $length < 1 || $length > self::LIMIT) {
                throw new DomainException('Choose a file between 1 byte and 12 MB.', 413);
            }
            if (!fflush($file)) throw new RuntimeException('Roster scratch write failed.');
            return $process($path);
        } finally {
            if (is_resource($file)) fclose($file);
            $removed = !is_file($path) || unlink($path);
            fclose($lock);
            if ($removed) unlink($lockPath);
            else throw new RuntimeException('Could not remove roster scratch.');
        }
    }

    public function cleanup(): int
    {
        $removed = 0;
        foreach (new DirectoryIterator($this->root) as $file) {
            if (!$file->isFile() || $file->isLink() || !preg_match('/^acxroster-[a-f0-9]{32}(?:\.lock)?$/D',$file->getFilename())
                || $file->getMTime() >= time() - self::TTL) continue;
            $entry = $file->getPathname();
            $path = str_ends_with($entry,'.lock') ? substr($entry,0,-5) : $entry;
            $lockPath = $path.'.lock';
            if (is_link($path) || is_link($lockPath)) continue;
            $handle = @fopen($lockPath, 'c+b');
            if (!$handle) continue;
            $removeLock = false;
            try {
                if (flock($handle, LOCK_EX | LOCK_NB)) {
                    clearstatcache(true,$path);
                    if (!is_file($path)) $removeLock = true;
                    elseif (filemtime($path) < time() - self::TTL && unlink($path)) {
                        $removeLock = true;
                        $removed++;
                    }
                }
            } finally {
                fclose($handle);
            }
            if ($removeLock && is_file($lockPath)) unlink($lockPath);
        }
        return $removed;
    }
}
