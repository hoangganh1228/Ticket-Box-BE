import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { BaseRepository } from "src/common/base/base.repository";
import { Users } from "src/database/entities/Users";
import { Repository } from "typeorm";

@Injectable()

export class UserRepository extends BaseRepository<Users> {
    constructor(@InjectRepository(Users) private readonly userRepo: Repository<Users>) {
        super(userRepo);
    }

    async uploadProfile(userId : number, avatarPath : string | null, body : any) {
        await this.userRepo.update(userId, { avatar : avatarPath, ...body });
        return this.userRepo.findOne({ where: { id: userId } });
    }
}