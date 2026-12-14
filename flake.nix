{
  description = "A Nix-flake-based Node.js development environment";

  inputs = {
    nixpkgs.url = "github:nixos/nixpkgs/nixos-25.05";
  };

  outputs = { self, nixpkgs, ... }:
    let
      system = "x86_64-linux";
      pkgs = import nixpkgs { inherit system; };
    in
    {
      devShells."${system}".default = pkgs.mkShell {
        packages = with pkgs; [
          nodejs_24
          nodePackages.pnpm
          (yarn.override { nodejs = nodejs_24; })
        ];

        shellHook = ''
          echo "node `node --version`"
        '';
      };
    };
}
